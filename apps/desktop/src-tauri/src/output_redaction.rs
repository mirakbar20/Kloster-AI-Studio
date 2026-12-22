use regex::Regex;
use std::sync::LazyLock;

const REDACTED: &str = "[REDACTED]";
const SECRET_TOKEN_PREFIXES: &[(&str, usize)] = &[
    ("sk-", 12),
    ("ghp_", 12),
    ("gho_", 12),
    ("ghu_", 12),
    ("ghs_", 12),
    ("ghr_", 12),
    ("github_pat_", 12),
    ("xoxb-", 8),
    ("xoxp-", 8),
    ("xoxa-", 8),
    ("xoxr-", 8),
    ("AIza", 16),
    ("sk_live_", 12),
    ("sk_test_", 12),
    ("rk_live_", 12),
    ("rk_test_", 12),
    ("whsec_", 12),
    ("glpat-", 12),
    ("npm_", 30),
    ("pypi-", 30),
    ("hf_", 24),
    ("gsk_", 24),
    ("shpat_", 24),
    ("dop_v1_", 24),
    ("xapp-", 8),
    ("ya29.", 16),
];

static AWS_ACCESS_KEY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[A-Z0-9]{16}\b").expect("valid pattern")
});

static JSON_WEB_TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")
        .expect("valid pattern")
});

/// `scheme://user:password@host`; the user name stays visible so the line keeps its meaning.
static URL_PASSWORD: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\b([a-z][a-z0-9+.-]*://[^\s:/@]*:)[^\s/@]+@").expect("valid pattern")
});

const SECRET_NAME: &str = r"[A-Za-z0-9_.-]*(?:passw(?:or)?d|passphrase|secret|secret[_-]?key|access[_-]?key|api[_-]?key|private[_-]?key|token|client[_-]?secret)";

/// `DB_PASSWORD=value`. A value that starts like an expression (`$VAR`, `{expr}`, `<T>`) is code,
/// not a credential.
static SECRET_ASSIGNMENT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(&format!(
        r#"(?i)(\b{SECRET_NAME}=)(?:"[^"\r\n]{{4,}}"|'[^'\r\n]{{4,}}'|[^\s"'$<{{(\[&;,]\S{{3,}})"#
    ))
    .expect("valid pattern")
});

/// `"password": "value"`, `password: 'value'`, and `password = "value"`.
static SECRET_QUOTED_FIELD: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(&format!(
        r#"(?i)(\b{SECRET_NAME}["']?\s*[:=]\s*)(?:"[^"\r\n]{{4,}}"|'[^'\r\n]{{4,}}')"#
    ))
    .expect("valid pattern")
});

fn redact_secret_fields(input: &str) -> String {
    let output = AWS_ACCESS_KEY.replace_all(input, REDACTED);
    let output = JSON_WEB_TOKEN.replace_all(&output, REDACTED);
    let output = URL_PASSWORD.replace_all(&output, format!("${{1}}{REDACTED}@"));
    let output = SECRET_ASSIGNMENT.replace_all(&output, format!("${{1}}{REDACTED}"));
    SECRET_QUOTED_FIELD
        .replace_all(&output, format!("${{1}}{REDACTED}"))
        .into_owned()
}

fn is_token_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'.' | b'/' | b'+' | b'=')
}

fn redact_prefixed_tokens(input: &str, prefix: &str, minimum_tail: usize) -> String {
    let bytes = input.as_bytes();
    let mut output = String::with_capacity(input.len());
    let mut index = 0usize;

    while index < bytes.len() {
        if input[index..].starts_with(prefix) {
            let mut end = index + prefix.len();
            while end < bytes.len() && is_token_byte(bytes[end]) {
                end += 1;
            }
            if end.saturating_sub(index + prefix.len()) >= minimum_tail {
                output.push_str(REDACTED);
                index = end;
                continue;
            }
        }
        let character = input[index..].chars().next().unwrap_or('\0');
        if character == '\0' {
            break;
        }
        output.push(character);
        index += character.len_utf8();
    }

    output
}

fn redact_private_key_blocks(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut remaining = input;

    while let Some(begin) = remaining.find("-----BEGIN ") {
        let after_begin = &remaining[begin..];
        let Some(header_end) = after_begin.find("PRIVATE KEY-----") else {
            output.push_str(&remaining[..begin + "-----BEGIN ".len()]);
            remaining = &remaining[begin + "-----BEGIN ".len()..];
            continue;
        };
        if header_end > 80 {
            output.push_str(&remaining[..begin + "-----BEGIN ".len()]);
            remaining = &remaining[begin + "-----BEGIN ".len()..];
            continue;
        }
        let block_start = begin;
        let search_from = begin + header_end + "PRIVATE KEY-----".len();
        let block_end = remaining[search_from..]
            .find("-----END ")
            .and_then(|end_start| {
                let tail = &remaining[search_from + end_start..];
                let line_end = tail.find('\n').unwrap_or(tail.len());
                tail[..line_end]
                    .contains("PRIVATE KEY-----")
                    .then_some(search_from + end_start + line_end)
            });

        output.push_str(&remaining[..block_start]);
        output.push_str("[REDACTED PRIVATE KEY]");
        remaining = match block_end {
            Some(end) => &remaining[end..],
            None => "",
        };
    }

    output.push_str(remaining);
    output
}

fn redact_bearer_tokens(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let bytes = input.as_bytes();
    let mut index = 0usize;

    while index < bytes.len() {
        let remainder = &input[index..];
        let prefix_len = remainder
            .get(..7)
            .is_some_and(|prefix| prefix.eq_ignore_ascii_case("bearer "))
            .then_some(7);

        if let Some(prefix_len) = prefix_len {
            let token_start = index + prefix_len;
            let mut token_end = token_start;
            while token_end < bytes.len() && is_token_byte(bytes[token_end]) {
                token_end += 1;
            }
            if token_end.saturating_sub(token_start) >= 8 {
                output.push_str(&input[index..token_start]);
                output.push_str(REDACTED);
                index = token_end;
                continue;
            }
        }

        let character = input[index..].chars().next().unwrap_or('\0');
        if character == '\0' {
            break;
        }
        output.push(character);
        index += character.len_utf8();
    }

    output
}

pub(crate) fn redact_sensitive_output(input: &str) -> String {
    let mut redacted = redact_private_key_blocks(input);
    for (prefix, minimum_tail) in SECRET_TOKEN_PREFIXES {
        redacted = redact_prefixed_tokens(&redacted, prefix, *minimum_tail);
    }
    redact_secret_fields(&redact_bearer_tokens(&redacted))
}

const MAX_STREAM_LINE_BYTES: usize = 64 * 1024;

pub(crate) struct StreamRedactor {
    pending: Vec<u8>,
    in_private_key_block: bool,
}

impl StreamRedactor {
    pub(crate) fn new() -> Self {
        Self {
            pending: Vec::new(),
            in_private_key_block: false,
        }
    }

    pub(crate) fn push(&mut self, chunk: &[u8]) -> String {
        self.pending.extend_from_slice(chunk);
        let mut output = String::new();
        loop {
            if let Some(index) = self.pending.iter().position(|byte| *byte == b'\n') {
                let line: Vec<u8> = self.pending.drain(..=index).collect();
                let text = String::from_utf8_lossy(&line);
                output.push_str(&self.redact_line(&text));
            } else if self.pending.len() >= MAX_STREAM_LINE_BYTES {
                let line = std::mem::take(&mut self.pending);
                let text = String::from_utf8_lossy(&line);
                output.push_str(&self.redact_line(&text));
            } else {
                break;
            }
        }
        output
    }

    pub(crate) fn finish(&mut self) -> String {
        let mut output = String::new();
        if !self.pending.is_empty() {
            let line = std::mem::take(&mut self.pending);
            let text = String::from_utf8_lossy(&line);
            output.push_str(&self.redact_line(&text));
        }
        if self.in_private_key_block {
            self.in_private_key_block = false;
            output.push_str("[REDACTED PRIVATE KEY]\n");
        }
        output
    }

    fn redact_line(&mut self, line: &str) -> String {
        let contains_begin = line.contains("-----BEGIN ") && line.contains("PRIVATE KEY-----");
        let contains_end = line.contains("-----END ") && line.contains("PRIVATE KEY-----");
        if self.in_private_key_block {
            if contains_end {
                self.in_private_key_block = false;
                return "[REDACTED PRIVATE KEY]\n".to_string();
            }
            return String::new();
        }
        if contains_begin {
            if contains_end {
                return "[REDACTED PRIVATE KEY]\n".to_string();
            }
            self.in_private_key_block = true;
            return String::new();
        }
        redact_sensitive_output(line)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_common_credential_patterns_and_preserves_benign_output() {
        let sample = "normal line 123\nkey=sk-abcdefghijklmnopqrstuvwxyz\nghp_abcdefghijklmnopqrstuvwxyz\nAuthorization: Bearer abcdefghijklmnopqrstuvwxyz\n";
        let redacted = redact_sensitive_output(sample);
        assert!(redacted.contains("normal line 123"));
        assert!(redacted.contains("key=[REDACTED]"));
        assert!(redacted.contains("[REDACTED]\n"));
        assert!(redacted.contains("Authorization: Bearer [REDACTED]"));
        assert!(!redacted.contains("abcdefghijklmnopqrstuvwxyz"));
    }

    // Assembled from parts: secret scanners block commits that contain a whole token, even a fake one.
    #[test]
    fn redacts_vendor_tokens() {
        for (prefix, body) in [
            ("sk_live_", "abcdefghijklmnopqrstuvwx"),
            ("glpat-", "abcdefghijklmnopqrst"),
            ("npm_", "abcdefghijklmnopqrstuvwxyz0123456789"),
        ] {
            assert_eq!(
                redact_sensitive_output(&format!("{prefix}{body}")),
                "[REDACTED]"
            );
        }
    }

    #[test]
    fn redacts_cloud_service_and_named_credentials() {
        for (sample, expected) in [
            ("id AKIAIOSFODNN7ABCDEFG end", "id [REDACTED] end"),
            (
                "aws_secret_access_key=wJalrXUtnFEMIK7MDENGbPxRfiCYzzzz",
                "aws_secret_access_key=[REDACTED]",
            ),
            (
                "jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.abcdefghijklmnop",
                "jwt [REDACTED]",
            ),
            (
                "postgres://admin:hunter2pass@db/prod",
                "postgres://admin:[REDACTED]@db/prod",
            ),
            ("DB_PASSWORD=hunter2pass", "DB_PASSWORD=[REDACTED]"),
            (
                r#"{"password": "hunter2 pass", "user": "ann"}"#,
                r#"{"password": [REDACTED], "user": "ann"}"#,
            ),
            ("client_secret: 'abcd1234'", "client_secret: [REDACTED]"),
        ] {
            assert_eq!(redact_sensitive_output(sample), expected);
        }
    }

    #[test]
    fn keeps_ordinary_program_output_readable() {
        for sample in [
            "test auth::rejects_password ... ok",
            "error[E0308]: expected `token: String`, found `&str`",
            "const password = getPassword();",
            "<Input password={value} />",
            "export TOKEN=$CI_TOKEN",
            "npm_config_registry=https://registry.npmjs.org/",
            "https://example.com:8080/path@v1",
            "see https://docs.rs/tokio/1.0/tokio",
        ] {
            assert_eq!(redact_sensitive_output(sample), sample);
        }
    }

    #[test]
    fn redacts_private_key_blocks_and_ignores_short_non_secret_tokens() {
        let sample = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\nskill-set sk-short ok";
        let redacted = redact_sensitive_output(sample);
        assert!(redacted.contains("[REDACTED PRIVATE KEY]"));
        assert!(!redacted.contains("BEGIN RSA PRIVATE KEY"));
        assert!(redacted.contains("skill-set sk-short ok"));
    }

    #[test]
    fn stream_redactor_handles_credentials_split_across_chunks() {
        let mut redactor = StreamRedactor::new();
        assert_eq!(redactor.push(b"key=sk-abcdefgh"), "");
        let output = redactor.push(b"ijklmnopqrstuvwxyz\nnext line\n");
        assert_eq!(output, "key=[REDACTED]\nnext line\n");
        let tail = redactor.push(b"tail=Bearer secret-token-value");
        assert_eq!(tail, "");
        assert_eq!(redactor.finish(), "tail=Bearer [REDACTED]");
    }

    #[test]
    fn stream_redactor_suppresses_private_key_block_lines() {
        let mut redactor = StreamRedactor::new();
        assert_eq!(redactor.push(b"before\n-----BEGIN OPENSSH "), "before\n");
        assert_eq!(
            redactor.push(b"PRIVATE KEY-----\nAAAA\nBBBB\n-----END OPENSSH "),
            ""
        );
        assert_eq!(
            redactor.push(b"PRIVATE KEY-----\nafter\n"),
            "[REDACTED PRIVATE KEY]\nafter\n"
        );
        assert_eq!(redactor.finish(), "");
    }
}
