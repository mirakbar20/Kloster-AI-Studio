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
];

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
    redact_bearer_tokens(&redacted)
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
