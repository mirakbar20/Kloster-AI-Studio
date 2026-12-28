use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub(crate) const PARSER_VERSION: &str = "verification-parser-v1";
pub(crate) const OUTPUT_PREVIEW_VERSION: &str = "head-tail-v1";
pub(crate) const OUTPUT_PREVIEW_CHARS: usize = 512;
pub(crate) const MCP_PROGRAM_PREFIX: &str = "mcp:";
/// A page that is read is kept as this program with its address.
pub(crate) const PAGE_PROGRAM: &str = "web:";
const MAX_COMMAND_DISPLAY_CHARS: usize = 512;
const MAX_VERIFICATION_RECEIPTS: usize = 20;
const MAX_COMPLETION_VERIFICATION_RESULTS: usize = MAX_VERIFICATION_RECEIPTS;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedTestSummary {
    pub framework: String,
    pub passed: i64,
    pub failed: i64,
    pub ignored: i64,
    pub skipped: i64,
    pub failure_names: Vec<String>,
    pub confidence: String,
    pub parser_version: String,
    pub truncated_input: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationIdentity {
    pub command_id: String,
    pub run_id: String,
    pub model_request_id: String,
    pub checkpoint_seq: i64,
    pub model_turn_index: i64,
    pub tool_call_id: Option<String>,
    pub origin_kind: String,
    pub execution_attempt_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationCommand {
    pub command_display: String,
    pub cwd_relative: String,
    pub risk_level: String,
    pub timeout_seconds: i64,
    pub kind: String,
    pub kind_confidence: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationExecution {
    pub execution_state: String,
    pub exit_code: Option<i64>,
    pub termination_confirmed: bool,
    pub cancelled: bool,
    pub timed_out: bool,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
    pub duration_ms: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationOutputPreview {
    pub stdout_chars: i64,
    pub stderr_chars: i64,
    pub stdout_truncated: bool,
    pub stderr_truncated: bool,
    pub stdout_head: String,
    pub stdout_tail: String,
    pub stderr_head: String,
    pub stderr_tail: String,
    pub omitted_output: bool,
    pub output_preview_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationReceipt {
    #[serde(flatten)]
    pub identity: VerificationIdentity,
    #[serde(flatten)]
    pub command: VerificationCommand,
    #[serde(flatten)]
    pub execution: VerificationExecution,
    #[serde(flatten)]
    pub output: VerificationOutputPreview,
    pub parser: Option<ParsedTestSummary>,
    pub fingerprint_before: Option<String>,
    pub fingerprint_after: Option<String>,
    pub fingerprint_coverage: String,
    pub freshness: String,
    pub stale_reasons: Vec<String>,
    pub evidence_kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationEvidenceSummary {
    pub command_id: String,
    pub command_display: String,
    pub kind: String,
    pub kind_confidence: String,
    pub execution_state: String,
    pub exit_code: Option<i64>,
    pub evidence_kind: String,
    pub parser: Option<ParsedTestSummary>,
    pub freshness: String,
    pub stale_reasons: Vec<String>,
    pub finished_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CompletionExecutionSummary {
    pub succeeded_operations: i64,
    pub failed_operations: i64,
    pub rejected_operations: i64,
    pub unknown_operations: i64,
    pub succeeded_commands: i64,
    pub failed_commands: i64,
    pub rejected_commands: i64,
    pub timed_out_commands: i64,
    pub cancelled_commands: i64,
    pub unknown_commands: i64,
    pub attested_commands: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CompletionAssessment {
    pub kind: String,
    pub reported_summary: String,
    pub execution_summary: CompletionExecutionSummary,
    pub verification_results: Vec<VerificationEvidenceSummary>,
    pub stale_reasons: Vec<String>,
    pub blockers: Vec<String>,
    pub assessed_at: i64,
    pub run_version: i64,
    pub checkpoint_seq: i64,
    pub workspace_fingerprint_at_assessment: Option<String>,
    pub fingerprint_coverage: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VerificationSummary {
    pub status: String,
    pub receipts: Vec<VerificationReceipt>,
    pub current_receipt: Option<VerificationReceipt>,
    pub stale_reasons: Vec<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct OperationAssessmentInput {
    pub decision_state: String,
    pub execution_state: String,
    pub finished_at: Option<i64>,
}

#[derive(Debug, Clone)]
pub(crate) struct CompletionCommandInput {
    pub id: String,
    pub decision_state: String,
    pub execution_state: String,
    pub verification_state: String,
    pub verification_outcome: Option<String>,
    pub finished_at: Option<i64>,
    pub receipt: Option<VerificationReceipt>,
}

#[derive(Debug, Clone)]
pub(crate) struct CompletionInput {
    pub reported_summary: String,
    pub assessed_at: i64,
    pub run_version: i64,
    pub checkpoint_seq: i64,
    pub current_fingerprint: Option<String>,
    pub operations: Vec<OperationAssessmentInput>,
    pub commands: Vec<CompletionCommandInput>,
}

#[derive(Debug, Clone)]
pub(crate) struct LoadedRunVerification {
    pub receipts: Vec<VerificationReceipt>,
    pub operations: Vec<OperationAssessmentInput>,
    pub commands: Vec<CompletionCommandInput>,
}

pub(crate) fn is_qualifying_verification_kind(kind: &str, confidence: &str) -> bool {
    matches!(kind, "test" | "build" | "lint" | "typecheck") && confidence != "low"
}

fn is_verification_kind(kind: &str) -> bool {
    matches!(kind, "test" | "build" | "lint" | "typecheck")
}

fn strip_ansi(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut characters = input.chars().peekable();
    while let Some(character) = characters.next() {
        if character != '\u{1b}' {
            output.push(character);
            continue;
        }
        match characters.peek().copied() {
            Some('[') => {
                characters.next();
                while let Some(next) = characters.next() {
                    if ('@'..='~').contains(&next) {
                        break;
                    }
                }
            }
            Some(']') => {
                characters.next();
                while let Some(next) = characters.next() {
                    if next == '\u{7}' {
                        break;
                    }
                    if next == '\u{1b}' && characters.peek() == Some(&'\\') {
                        characters.next();
                        break;
                    }
                }
            }
            Some(_) => {
                characters.next();
            }
            None => {}
        }
    }
    output
}

fn parse_count_and_word(token: &str) -> Option<(i64, String)> {
    let mut pieces = token.split_whitespace();
    let count = pieces.next()?.parse::<i64>().ok()?;
    if count < 0 {
        return None;
    }
    let word = pieces
        .next()?
        .trim_matches(|character: char| matches!(character, ',' | ';' | '.' | ')' | '('));
    let word = word.to_ascii_lowercase();
    if pieces.next().is_some() {
        return None;
    }
    Some((count, word))
}

fn apply_count_word(
    word: &str,
    count: i64,
    counts: &mut (i64, i64, i64, i64),
    xfail_seen: &mut bool,
) -> bool {
    match word {
        "passed" => counts.0 += count,
        "failed" => counts.1 += count,
        "ignored" => counts.2 += count,
        "skipped" => counts.3 += count,
        "xfailed" => {
            counts.1 += count;
            *xfail_seen = true;
        }
        "xpassed" => {
            counts.0 += count;
            *xfail_seen = true;
        }
        "todo" => counts.3 += count,
        "pending" => counts.3 += count,
        "error" | "errors" => counts.1 += count,
        _ => return false,
    }
    true
}

fn parse_cargo_summary_line(line: &str) -> Option<(i64, i64, i64, i64)> {
    let trimmed = line.trim_start();
    let rest = trimmed.strip_prefix("test result:")?.trim_start();
    let rest = rest
        .split_once('.')
        .map(|(_, remaining)| remaining)
        .unwrap_or(rest);
    if !rest.contains("passed") || !rest.contains("failed") {
        return None;
    }
    let mut counts = (0, 0, 0, 0);
    let mut recognized = false;
    for segment in rest.split(';') {
        if let Some((count, word)) = parse_count_and_word(segment.trim()) {
            let mut ignored_xfail = false;
            if apply_count_word(&word, count, &mut counts, &mut ignored_xfail)
                && matches!(word.as_str(), "passed" | "failed" | "ignored" | "skipped")
            {
                recognized = true;
            }
        }
    }
    recognized.then_some(counts)
}

fn parse_pytest_tokens(input: &str) -> Option<(i64, i64, i64, i64, bool)> {
    let mut counts = (0, 0, 0, 0);
    let mut recognized = false;
    let mut xfail_seen = false;
    for segment in input.split(',') {
        let segment = segment.trim();
        if segment.is_empty() {
            continue;
        }
        let mut pieces = segment.split_whitespace();
        let Some(raw_count) = pieces.next() else {
            continue;
        };
        let Ok(count) = raw_count.parse::<i64>() else {
            return None;
        };
        if count < 0 {
            return None;
        }
        let Some(word) = pieces.next() else {
            continue;
        };
        if pieces.next().is_some() {
            return None;
        }
        let word = word.to_ascii_lowercase();
        if matches!(
            word.as_str(),
            "passed"
                | "failed"
                | "skipped"
                | "ignored"
                | "xfailed"
                | "xpassed"
                | "error"
                | "errors"
                | "deselected"
                | "warnings"
                | "warning"
        ) {
            if matches!(word.as_str(), "deselected" | "warnings" | "warning") {
                continue;
            }
            if apply_count_word(&word, count, &mut counts, &mut xfail_seen) {
                recognized = true;
            }
        }
    }
    recognized.then_some((counts.0, counts.1, counts.2, counts.3, xfail_seen))
}

fn pytest_duration_suffix(input: &str) -> Option<(&str, &str)> {
    let trimmed = input.trim();
    let (before, after) = trimmed.rsplit_once(" in ")?;
    let duration = after.trim();
    let duration = duration.trim_end_matches('=').trim();
    if duration.is_empty() || !duration.ends_with('s') {
        return None;
    }
    let numeric = duration.trim_end_matches('s').trim();
    if numeric.is_empty()
        || !numeric
            .chars()
            .all(|character| character.is_ascii_digit() || character == '.')
        || !numeric.chars().any(|character| character.is_ascii_digit())
    {
        return None;
    }
    Some((before.trim(), duration))
}

fn parse_tests_line(line: &str) -> Option<((i64, i64, i64, i64), bool)> {
    let trimmed = line.trim();
    let rest = trimmed.strip_prefix("Tests")?;
    let (has_colon, rest) = if let Some(rest) = rest.strip_prefix(':') {
        (true, rest)
    } else if rest.starts_with(char::is_whitespace) {
        (false, rest)
    } else {
        return None;
    };
    let mut rest = rest.trim();
    if let Some(open) = rest.rfind('(')
        && rest.ends_with(')')
        && rest[open + 1..rest.len() - 1]
            .trim()
            .chars()
            .all(|character| character.is_ascii_digit())
    {
        rest = rest[..open].trim();
    }
    let mut counts = (0, 0, 0, 0);
    let mut ignored_xfail = false;
    let mut recognized = false;
    for segment in rest.split(['|', ',']) {
        if let Some((count, word)) = parse_count_and_word(segment.trim()) {
            if matches!(
                word.as_str(),
                "passed" | "failed" | "ignored" | "skipped" | "todo" | "pending"
            ) && apply_count_word(&word, count, &mut counts, &mut ignored_xfail)
            {
                recognized = true;
            }
        }
    }
    recognized.then_some((counts, has_colon))
}

fn split_alnum_words(input: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut current = String::new();
    for character in input.chars() {
        if character.is_ascii_alphanumeric() {
            current.push(character.to_ascii_lowercase());
        } else if !current.is_empty() {
            words.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        words.push(current);
    }
    words
}

const MAX_FAILURE_NAMES: usize = 12;
const MAX_FAILURE_NAME_CHARS: usize = 240;
const OUTPUT_OMITTED_PREFIX: &str = "[... output omitted: ";

fn matches_duration_suffix(candidate: &str) -> bool {
    let trimmed = candidate.trim_start_matches(char::is_whitespace);
    if trimmed.len() == candidate.len() {
        return false;
    }
    let (trimmed, parenthesized) = match trimmed.strip_prefix('(') {
        Some(rest) => (rest, true),
        None => (trimmed, false),
    };
    let bytes = trimmed.as_bytes();
    let mut index = 0usize;
    while index < bytes.len() && bytes[index].is_ascii_digit() {
        index += 1;
    }
    if index == 0 {
        return false;
    }
    if index < bytes.len() && bytes[index] == b'.' {
        index += 1;
        let fraction_start = index;
        while index < bytes.len() && bytes[index].is_ascii_digit() {
            index += 1;
        }
        if index == fraction_start {
            return false;
        }
    }
    let mut rest = trimmed[index..].trim_start_matches(char::is_whitespace);
    if let Some(stripped) = rest.strip_prefix(['m', 'M']) {
        rest = stripped;
    }
    if let Some(stripped) = rest.strip_prefix(['s', 'S']) {
        rest = stripped;
    } else {
        return false;
    }
    if parenthesized {
        let Some(closing) = rest.strip_prefix(')') else {
            return false;
        };
        rest = closing;
    }
    rest.chars().all(char::is_whitespace)
}

fn strip_duration_suffix(name: &str) -> &str {
    for (index, character) in name.char_indices() {
        if character.is_whitespace() && matches_duration_suffix(&name[index..]) {
            return &name[..index];
        }
    }
    name
}

fn add_failure_name(names: &mut Vec<String>, value: &str) {
    if names.len() >= MAX_FAILURE_NAMES {
        return;
    }
    let without_duration = strip_duration_suffix(value);
    let name: String = without_duration
        .trim()
        .chars()
        .take(MAX_FAILURE_NAME_CHARS)
        .collect();
    if !name.is_empty() && !names.contains(&name) {
        names.push(name);
    }
}

fn cargo_failure_name(line: &str) -> Option<&str> {
    let rest = line.strip_prefix("----")?;
    if !rest.starts_with(char::is_whitespace) {
        return None;
    }
    let inner = rest.strip_suffix("----")?;
    if !inner.ends_with(char::is_whitespace) {
        return None;
    }
    let inner = inner.trim();
    let prefix = inner.strip_suffix("stdout")?;
    if !prefix.ends_with(char::is_whitespace) {
        return None;
    }
    let name = prefix.trim();
    (!name.is_empty()).then_some(name)
}

fn pytest_failure_name(line: &str) -> Option<&str> {
    let rest = line
        .strip_prefix("FAILED")
        .or_else(|| line.strip_prefix("ERROR"))?;
    if !rest.starts_with(char::is_whitespace) {
        return None;
    }
    let rest = rest.trim_start();
    if rest.is_empty() {
        return None;
    }
    for (index, character) in rest.char_indices() {
        if character != '-' || index == 0 {
            continue;
        }
        let before = &rest[..index];
        let after = &rest[index + 1..];
        if before.ends_with(char::is_whitespace) && after.starts_with(char::is_whitespace) {
            return Some(before.trim_end());
        }
    }
    Some(rest)
}

fn runner_failure_name(line: &str) -> Option<&str> {
    let trimmed = line.trim_start();
    for marker in [
        "FAIL", "\u{00d7}", "\u{2715}", "\u{2717}", "\u{2716}", "\u{25cf}",
    ] {
        if let Some(rest) = trimmed.strip_prefix(marker)
            && rest.starts_with(char::is_whitespace)
        {
            let name = rest.trim_start();
            if !name.is_empty() {
                return Some(name);
            }
        }
    }
    None
}

fn collect_failure_names(cleaned: &str) -> Vec<String> {
    let mut names = Vec::new();
    for line in cleaned.lines() {
        if let Some(name) = cargo_failure_name(line) {
            add_failure_name(&mut names, name);
        } else if let Some(name) = pytest_failure_name(line) {
            add_failure_name(&mut names, name);
        } else if let Some(name) = runner_failure_name(line) {
            let trimmed = name.trim();
            if !trimmed.eq_ignore_ascii_case("failing tests:")
                && !trimmed.eq_ignore_ascii_case("failing tests")
            {
                add_failure_name(&mut names, name);
            }
        }
    }
    names
}

fn has_no_tests_marker(cleaned: &str) -> bool {
    let lower = cleaned.to_ascii_lowercase();
    for needle in [
        "no tests to run",
        "no tests found",
        "no tests ran",
        "no tests executed",
        "no tests collected",
        "[no test files]",
        "executed 0 tests",
    ] {
        if lower.contains(needle) {
            return true;
        }
    }
    let tokens: Vec<&str> = lower
        .split_whitespace()
        .map(|token| {
            token.trim_matches(|character: char| {
                !character.is_ascii_alphanumeric() && character != ':' && character != '_'
            })
        })
        .collect();
    tokens
        .windows(2)
        .any(|pair| pair[0] == "0" && matches!(pair[1], "passing" | "example" | "examples"))
        || tokens.windows(3).any(|triple| {
            triple[0] == "total" && matches!(triple[1], "tests" | "tests:") && triple[2] == "0"
        })
}

fn has_omitted_output_marker(input: &str) -> bool {
    let mut cursor = 0usize;
    while let Some(offset) = input[cursor..].find(OUTPUT_OMITTED_PREFIX) {
        let after_prefix = &input[cursor + offset + OUTPUT_OMITTED_PREFIX.len()..];
        let digits = after_prefix.bytes().take_while(u8::is_ascii_digit).count();
        if digits > 0 {
            let suffix = &after_prefix[digits..];
            if suffix.starts_with(" characters ...]") || suffix.starts_with(" bytes ...]") {
                return true;
            }
        }
        cursor += offset + OUTPUT_OMITTED_PREFIX.len();
        if cursor >= input.len() {
            break;
        }
    }
    false
}

fn parse_node_summary_line(line: &str) -> Option<(&str, u64)> {
    let trimmed = line.trim();
    let rest = trimmed
        .strip_prefix('\u{2139}')
        .or_else(|| trimmed.strip_prefix('#'))?;
    if !rest.starts_with(char::is_whitespace) {
        return None;
    }
    let mut parts = rest.split_whitespace();
    let label = parts.next()?;
    if !matches!(
        label,
        "tests" | "suites" | "pass" | "fail" | "cancelled" | "skipped" | "todo" | "duration_ms"
    ) {
        return None;
    }
    let value = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((label, value))
}

pub(crate) fn parse_test_summary(output: &str, truncated: bool) -> Option<ParsedTestSummary> {
    if output.trim().is_empty() {
        return None;
    }
    let cleaned = strip_ansi(output);
    let truncated_input = truncated || has_omitted_output_marker(&cleaned);

    let mut cargo_counts = (0, 0, 0, 0);
    let mut tests_counts = (0, 0, 0, 0);
    let mut pytest_counts = (0, 0, 0, 0);
    let mut cargo_found = false;
    let mut pytest_framed_found = false;
    let mut pytest_fallback_found = false;
    let mut tests_line_count = 0usize;
    let mut has_test_suites = false;
    let mut jest_line_seen = false;
    let mut vitest_line_seen = false;
    let mut xfail_seen = false;
    let mut summary_line_count = 0usize;
    let mut node_has_tests = false;
    let mut node_saw_pass = false;
    let mut node_saw_fail = false;
    let mut node_summary_lines = 0usize;
    let mut node_counts = (0i64, 0i64, 0i64);

    for line in cleaned.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("Test Files") {
            continue;
        }
        if trimmed.starts_with("Test Suites:") {
            has_test_suites = true;
            continue;
        }
        if let Some((label, value)) = parse_node_summary_line(line) {
            let count = i64::try_from(value).unwrap_or(i64::MAX);
            match label {
                "tests" => node_has_tests = true,
                "pass" => {
                    node_saw_pass = true;
                    node_summary_lines += 1;
                    node_counts.0 = node_counts.0.saturating_add(count);
                }
                "fail" => {
                    node_saw_fail = true;
                    node_summary_lines += 1;
                    node_counts.1 = node_counts.1.saturating_add(count);
                }
                "cancelled" | "skipped" | "todo" => {
                    node_counts.2 = node_counts.2.saturating_add(count);
                }
                _ => {}
            }
            continue;
        }
        if let Some(counts) = parse_cargo_summary_line(line) {
            cargo_found = true;
            cargo_counts.0 += counts.0;
            cargo_counts.1 += counts.1;
            cargo_counts.2 += counts.2;
            cargo_counts.3 += counts.3;
            continue;
        }
        if trimmed.starts_with("===") && trimmed.ends_with("===") && trimmed.len() > 6 {
            let inner = trimmed.trim_matches('=').trim();
            if let Some((before_duration, _)) = pytest_duration_suffix(inner)
                && let Some((passed, failed, ignored, skipped, line_xfail)) =
                    parse_pytest_tokens(before_duration)
            {
                pytest_framed_found = true;
                summary_line_count += 1;
                pytest_counts.0 += passed;
                pytest_counts.1 += failed;
                pytest_counts.2 += ignored;
                pytest_counts.3 += skipped;
                xfail_seen |= line_xfail;
                continue;
            }
        }
        if let Some((counts, has_colon)) = parse_tests_line(line) {
            tests_line_count += 1;
            summary_line_count += 1;
            tests_counts.0 += counts.0;
            tests_counts.1 += counts.1;
            tests_counts.2 += counts.2;
            tests_counts.3 += counts.3;
            if has_colon {
                jest_line_seen = true;
            } else {
                vitest_line_seen = true;
            }
            continue;
        }
        if !trimmed.starts_with("===")
            && let Some((before_duration, after)) = pytest_duration_suffix(line)
            && after.chars().any(|character| character.is_ascii_digit())
            && let Some((passed, failed, ignored, skipped, line_xfail)) =
                parse_pytest_tokens(before_duration)
        {
            pytest_fallback_found = true;
            summary_line_count += 1;
            pytest_counts.0 += passed;
            pytest_counts.1 += failed;
            pytest_counts.2 += ignored;
            pytest_counts.3 += skipped;
            xfail_seen |= line_xfail;
        }
    }

    let (framework, passed, failed, ignored, skipped) = if cargo_found {
        (
            "cargo",
            cargo_counts.0,
            cargo_counts.1,
            cargo_counts.2,
            cargo_counts.3,
        )
    } else if pytest_framed_found || pytest_fallback_found {
        (
            "pytest",
            pytest_counts.0,
            pytest_counts.1,
            pytest_counts.2,
            pytest_counts.3,
        )
    } else if node_has_tests && node_saw_pass && node_saw_fail {
        ("node", node_counts.0, node_counts.1, 0, node_counts.2)
    } else if tests_line_count > 0 {
        let framework = if has_test_suites || jest_line_seen || !vitest_line_seen {
            "jest"
        } else {
            "vitest"
        };
        (
            framework,
            tests_counts.0,
            tests_counts.1,
            tests_counts.2,
            tests_counts.3,
        )
    } else {
        let mut generic = (0, 0, 0, 0);
        let words = split_alnum_words(&cleaned);
        let mut index = 0usize;
        let mut recognized = false;
        while index + 1 < words.len() {
            let count = words[index].parse::<i64>().ok();
            let word = words[index + 1].as_str();
            if let Some(count) = count
                && count >= 0
                && matches!(
                    word,
                    "passed" | "failed" | "ignored" | "skipped" | "xfailed" | "xpassed"
                )
            {
                let mut ignored_xfail = false;
                if apply_count_word(word, count, &mut generic, &mut ignored_xfail) {
                    recognized = true;
                }
                xfail_seen |= ignored_xfail;
                index += 2;
                continue;
            }
            index += 1;
        }
        if !recognized {
            if has_no_tests_marker(&cleaned) {
                return Some(ParsedTestSummary {
                    framework: "generic".to_string(),
                    passed: 0,
                    failed: 0,
                    ignored: 0,
                    skipped: 0,
                    failure_names: collect_failure_names(&cleaned),
                    confidence: "low".to_string(),
                    parser_version: PARSER_VERSION.to_string(),
                    truncated_input,
                });
            }
            return None;
        }
        ("generic", generic.0, generic.1, generic.2, generic.3)
    };

    let confidence = if truncated_input
        || xfail_seen
        || framework == "generic"
        || (framework == "node" && node_summary_lines > 2)
        || (framework != "cargo" && framework != "node" && summary_line_count > 1)
    {
        "low"
    } else if framework == "pytest" && !pytest_framed_found {
        "medium"
    } else {
        "high"
    };
    let failure_names = collect_failure_names(&cleaned);
    Some(ParsedTestSummary {
        framework: framework.to_string(),
        passed,
        failed,
        ignored,
        skipped,
        failure_names,
        confidence: confidence.to_string(),
        parser_version: PARSER_VERSION.to_string(),
        truncated_input,
    })
}

fn normalize_program(program: &str) -> String {
    let mut normalized = program.trim().to_ascii_lowercase();
    for suffix in [".exe", ".cmd", ".bat", ".com"] {
        if let Some(stripped) = normalized.strip_suffix(suffix) {
            normalized = stripped.to_string();
            break;
        }
    }
    normalized
}

fn first_positional(args: &[String]) -> Option<&str> {
    args.iter()
        .find(|argument| !argument.starts_with('-') && !argument.starts_with('+'))
        .map(String::as_str)
}

fn classify_script_name(name: &str) -> (&'static str, &'static str) {
    match name {
        "test" => ("test", "high"),
        "build" => ("build", "high"),
        "lint" => ("lint", "high"),
        "typecheck" | "type-check" => ("typecheck", "high"),
        "format:check" | "fmt:check" => ("format", "high"),
        _ if name.starts_with("test:") => ("test", "high"),
        _ if name.starts_with("build:") => ("build", "high"),
        _ if name.starts_with("lint:") => ("lint", "high"),
        _ => ("unknown", "low"),
    }
}

fn skip_option_value(args: &[String], index: usize, options: &[&str]) -> usize {
    let value = args[index].as_str();
    if options.contains(&value) {
        index + 2
    } else {
        index + 1
    }
}

fn find_first_positional_from(
    args: &[String],
    mut index: usize,
    options: &[&str],
) -> Option<String> {
    while index < args.len() {
        let argument = args[index].as_str();
        if argument.starts_with('-') {
            index = skip_option_value(args, index, options);
            continue;
        }
        return Some(argument.to_string());
    }
    None
}

fn find_positional_index(args: &[String], target: &str, options: &[&str]) -> Option<usize> {
    let mut index = 0usize;
    while index < args.len() {
        let argument = args[index].as_str();
        if argument.starts_with('-') {
            index = skip_option_value(args, index, options);
            continue;
        }
        if argument == target {
            return Some(index);
        }
        index += 1;
    }
    None
}

fn classify_package_manager(
    program: &str,
    args: &[String],
) -> Option<(&'static str, &'static str)> {
    if matches!(program, "pnpm" | "npm" | "yarn" | "bun")
        && args
            .iter()
            .any(|argument| matches!(argument.as_str(), "-v" | "-V"))
    {
        return Some(("unknown", "low"));
    }
    match program {
        "pnpm" => {
            let options = ["--filter", "-F", "--dir", "-C", "--config", "--reporter"];
            let mut index = 0usize;
            let mut script: Option<String> = None;
            while index < args.len() {
                let argument = args[index].as_str();
                if argument.starts_with('-') {
                    index = skip_option_value(args, index, &options);
                    continue;
                }
                if argument == "run" {
                    script = find_first_positional_from(args, index + 1, &options);
                    break;
                }
                script = Some(argument.to_string());
                break;
            }
            let script = script?;
            if script == "run" {
                return Some(("unknown", "low"));
            }
            Some(classify_script_name(&script))
        }
        "npm" => {
            let options = [
                "--workspace",
                "-w",
                "--prefix",
                "--filter",
                "--registry",
                "--userconfig",
                "--tag",
                "--otp",
                "--location",
            ];
            let first = find_first_positional_from(args, 0, &options)?;
            if first == "test" {
                return Some(("test", "high"));
            }
            if first == "run" || first == "run-script" {
                let position = find_positional_index(args, &first, &options)?;
                let script = find_first_positional_from(args, position + 1, &options)?;
                return Some(classify_script_name(&script));
            }
            Some(("unknown", "low"))
        }
        "yarn" => {
            let options = [
                "--cwd",
                "--modules-folder",
                "--registry",
                "--network-timeout",
            ];
            let first = find_first_positional_from(args, 0, &options)?;
            if first == "workspace" {
                let position = find_positional_index(args, "workspace", &options)?;
                let workspace = find_first_positional_from(args, position + 1, &options)?;
                let workspace_position = find_positional_index(args, &workspace, &options)?;
                let script_or_run =
                    find_first_positional_from(args, workspace_position + 1, &options)?;
                let script = if script_or_run == "run" {
                    let run_position = find_positional_index(args, "run", &options)?;
                    find_first_positional_from(args, run_position + 1, &options)?
                } else {
                    script_or_run
                };
                return Some(classify_script_name(&script));
            }
            if first == "run" {
                let position = find_positional_index(args, "run", &options)?;
                let script = find_first_positional_from(args, position + 1, &options)?;
                return Some(classify_script_name(&script));
            }
            if [
                "install",
                "add",
                "remove",
                "upgrade",
                "why",
                "info",
                "config",
                "cache",
                "global",
                "init",
                "link",
                "pack",
                "publish",
                "version",
                "workspaces",
                "exec",
                "dlx",
                "node",
                "npm",
                "plugin",
                "set",
                "help",
                "start",
            ]
            .contains(&first.as_str())
            {
                return Some(("unknown", "low"));
            }
            Some(classify_script_name(&first))
        }
        "bun" => {
            let options = ["--cwd", "--filter", "--elide", "--preload"];
            let first = find_first_positional_from(args, 0, &options)?;
            if first == "run" {
                let position = find_positional_index(args, "run", &options)?;
                let script = find_first_positional_from(args, position + 1, &options)?;
                return Some(classify_script_name(&script));
            }
            if first == "test" {
                return Some(("test", "high"));
            }
            Some(("unknown", "low"))
        }
        _ => None,
    }
}

fn flag_base(argument: &str) -> &str {
    if argument.starts_with("--") {
        argument.split_once('=').map_or(argument, |(name, _)| name)
    } else {
        argument
    }
}

fn has_any_lower(lower_args: &[String], flags: &[&str]) -> bool {
    lower_args
        .iter()
        .any(|argument| flags.contains(&flag_base(argument)))
}

fn non_verification_flag_override(lower_args: &[String]) -> Option<(&'static str, &'static str)> {
    const METADATA_OR_MUTATING_FLAGS: &[&str] = &[
        "--help",
        "-h",
        "--version",
        "--collect-only",
        "--co",
        "--list",
        "--list-tests",
        "--listtests",
        "--list-reporters",
        "--list-interfaces",
        "--no-run",
        "--dry-run",
        "--dry",
        "--setup-plan",
        "--passwithnotests",
        "--pass-with-no-tests",
        "--showconfig",
        "--show-config",
        "--print-config",
        "--show-settings",
        "--show-files",
        "--env-info",
        "--init",
        "--clearcache",
        "--clear-cache",
        "--fix",
        "--fix-only",
        "--fix-dry-run",
        "--add-noqa",
        "--write",
        "--apply",
        "--apply-unsafe",
    ];
    if lower_args
        .iter()
        .any(|argument| METADATA_OR_MUTATING_FLAGS.contains(&flag_base(argument)))
    {
        return Some(("unknown", "low"));
    }
    if lower_args.iter().any(|argument| {
        matches!(
            flag_base(argument),
            "--watch" | "--watchall" | "--watch-all"
        )
    }) {
        return Some(("unknown", "high"));
    }
    None
}

fn go_test_has_no_match_filter(args: &[String]) -> bool {
    let mut index = 0usize;
    while index < args.len() {
        let argument = args[index].trim();
        let value = if argument == "-run" || argument == "--run" {
            index += 1;
            args.get(index).map(|value| value.trim())
        } else {
            argument
                .strip_prefix("-run=")
                .or_else(|| argument.strip_prefix("--run="))
                .map(str::trim)
        };
        if let Some(value) = value
            && (value.is_empty() || value == "^$")
        {
            return true;
        }
        index += 1;
    }
    false
}

pub(crate) fn classify_command_kind(
    program: &str,
    args: &[String],
) -> (&'static str, &'static str) {
    // What an MCP server says about itself is no evidence that a check passed.
    if program.starts_with(MCP_PROGRAM_PREFIX) || program == PAGE_PROGRAM {
        return ("unknown", "low");
    }
    let program = normalize_program(program);
    let lower_args: Vec<String> = args
        .iter()
        .map(|argument| argument.trim().to_ascii_lowercase())
        .collect();
    if let Some(result) = non_verification_flag_override(&lower_args) {
        return result;
    }
    if let Some(result) = classify_package_manager(&program, args) {
        return result;
    }

    match program.as_str() {
        "cargo" => {
            if args.iter().any(|argument| argument == "-V") {
                return ("unknown", "low");
            }
            let command_options = ["--color", "--config", "--explain", "--manifest-path"];
            let mut index = 0usize;
            let mut subcommand: Option<&str> = None;
            while index < args.len() {
                let argument = args[index].as_str();
                if argument.starts_with('+') {
                    index += 1;
                    continue;
                }
                if argument.starts_with('-') {
                    index = skip_option_value(args, index, &command_options);
                    continue;
                }
                subcommand = Some(argument);
                break;
            }
            match subcommand {
                Some("test") => ("test", "high"),
                Some("build") => ("build", "high"),
                Some("check") => ("typecheck", "high"),
                Some("clippy") => ("lint", "high"),
                Some("fmt") if args.iter().any(|argument| argument == "--check") => {
                    ("format", "high")
                }
                _ => ("unknown", "low"),
            }
        }
        "go" => match first_positional(&lower_args) {
            Some("test") => {
                if go_test_has_no_match_filter(args)
                    || lower_args.iter().any(|argument| {
                        argument == "-list"
                            || argument.starts_with("-list=")
                            || argument == "-c"
                            || argument == "-n"
                    })
                {
                    ("unknown", "low")
                } else {
                    ("test", "high")
                }
            }
            Some("build") => ("build", "high"),
            Some("vet") => ("lint", "high"),
            _ => ("unknown", "low"),
        },
        "pytest" | "py.test" => {
            if args.iter().any(|argument| argument == "-V")
                || has_any_lower(
                    &lower_args,
                    &[
                        "--fixtures",
                        "--fixtures-per-test",
                        "--markers",
                        "--funcargs",
                    ],
                )
            {
                ("unknown", "low")
            } else {
                ("test", "high")
            }
        }
        "python" | "python3" | "py" => {
            for (index, argument) in args.iter().enumerate() {
                if argument == "-m" {
                    let module_args = args.get(index + 2..).unwrap_or(&[]);
                    let module_lower: Vec<String> = module_args
                        .iter()
                        .map(|value| value.trim().to_ascii_lowercase())
                        .collect();
                    return match args.get(index + 1).map(String::as_str) {
                        Some("pytest") => {
                            if module_args.iter().any(|value| value == "-V")
                                || has_any_lower(
                                    &module_lower,
                                    &[
                                        "--fixtures",
                                        "--fixtures-per-test",
                                        "--markers",
                                        "--funcargs",
                                    ],
                                )
                            {
                                ("unknown", "low")
                            } else {
                                ("test", "high")
                            }
                        }
                        Some("unittest") => ("test", "high"),
                        _ => ("unknown", "low"),
                    };
                }
                if argument == "-c" || argument == "-e" {
                    return ("unknown", "high");
                }
            }
            ("unknown", "low")
        }
        "vitest" => {
            if args.iter().any(|argument| argument == "-v") {
                return ("unknown", "low");
            }
            if lower_args
                .iter()
                .any(|argument| argument == "--watch" || argument == "-w")
            {
                return ("unknown", "high");
            }
            match first_positional(&lower_args) {
                Some("run") => ("test", "high"),
                _ => ("unknown", "high"),
            }
        }
        "jest" => {
            if args.iter().any(|argument| argument == "-v") {
                return ("unknown", "low");
            }
            if lower_args
                .iter()
                .any(|argument| argument == "--watch" || argument == "--watchall")
            {
                ("unknown", "high")
            } else {
                ("test", "high")
            }
        }
        "mocha" => {
            if args.iter().any(|argument| argument == "-V") {
                return ("unknown", "low");
            }
            if lower_args
                .iter()
                .any(|argument| argument == "--watch" || argument == "-w")
            {
                ("unknown", "high")
            } else {
                ("test", "high")
            }
        }
        "tsc" => {
            if args
                .iter()
                .any(|argument| argument == "-v" || argument == "-V")
            {
                return ("unknown", "low");
            }
            if lower_args
                .iter()
                .any(|argument| argument == "--watch" || argument == "-w")
            {
                return ("unknown", "high");
            }
            if args.iter().any(|argument| argument == "--noEmit") {
                ("typecheck", "high")
            } else {
                ("unknown", "low")
            }
        }
        "eslint" => {
            if args.iter().any(|argument| argument == "-v") {
                ("unknown", "low")
            } else {
                ("lint", "high")
            }
        }
        "ruff" => {
            if args.iter().any(|argument| argument == "-V") {
                return ("unknown", "low");
            }
            match first_positional(&lower_args) {
                Some("check") => ("lint", "high"),
                _ => ("unknown", "low"),
            }
        }
        "biome" => match first_positional(&lower_args) {
            Some("check") => ("lint", "high"),
            _ => ("unknown", "low"),
        },
        "prettier" => {
            if lower_args
                .iter()
                .any(|argument| argument == "--check" || argument == "-c")
            {
                ("format", "high")
            } else {
                ("unknown", "low")
            }
        }
        "black" => {
            if lower_args.iter().any(|argument| argument == "--check") {
                ("format", "high")
            } else {
                ("unknown", "low")
            }
        }
        "node" | "nodejs" => {
            if lower_args
                .iter()
                .any(|argument| matches!(argument.as_str(), "-e" | "--eval" | "-p" | "--print"))
            {
                ("unknown", "high")
            } else if lower_args.iter().any(|argument| argument == "--test") {
                ("test", "high")
            } else {
                ("unknown", "low")
            }
        }
        "sh" | "bash" | "zsh" | "fish" | "cmd" | "powershell" | "pwsh" | "cscript" | "wscript" => {
            ("unknown", "high")
        }
        _ => ("unknown", "low"),
    }
}

fn looks_sensitive_flag(argument: &str) -> bool {
    let trimmed = argument.trim();
    if !trimmed.starts_with('-') {
        return false;
    }
    let name = trimmed.trim_start_matches('-').to_ascii_lowercase();
    if name.is_empty() {
        return false;
    }
    let compact = name.replace('_', "-");
    [
        "token",
        "password",
        "passwd",
        "secret",
        "key",
        "auth",
        "credential",
    ]
    .iter()
    .any(|hint| compact.contains(hint))
}

pub(crate) fn sanitize_command_display(program: &str, arguments: &[String]) -> String {
    if program == PAGE_PROGRAM {
        return arguments.first().cloned().unwrap_or_default();
    }
    let mut rendered = Vec::with_capacity(arguments.len() + 1);
    // An MCP call is kept as the program `mcp:<server>`. No command can have a colon in its name.
    rendered.push(
        program
            .strip_prefix(MCP_PROGRAM_PREFIX)
            .map_or_else(|| program.to_string(), |server| format!("{server}:")),
    );
    let mut redact_next = false;
    for argument in arguments {
        if redact_next {
            rendered.push("[REDACTED]".to_string());
            redact_next = false;
            continue;
        }
        if let Some((key, _)) = argument.split_once('=')
            && looks_sensitive_flag(key)
        {
            rendered.push(format!("{key}=[REDACTED]"));
            continue;
        }
        if argument.starts_with('-') && looks_sensitive_flag(argument) {
            rendered.push(argument.clone());
            redact_next = true;
            continue;
        }
        rendered.push(argument.clone());
    }
    let joined = crate::output_redaction::redact_sensitive_output(&rendered.join(" "));
    if joined.chars().count() > MAX_COMMAND_DISPLAY_CHARS {
        let mut truncated: String = joined.chars().take(MAX_COMMAND_DISPLAY_CHARS - 1).collect();
        truncated.push('…');
        truncated
    } else {
        joined
    }
}

pub(crate) fn head_tail_preview(text: &str, max_chars: usize) -> (String, String) {
    let total = text.chars().count();
    if total == 0 {
        return (String::new(), String::new());
    }
    let head: String = text.chars().take(max_chars).collect();
    let tail: String = if total <= max_chars {
        String::new()
    } else {
        text.chars().skip(total - max_chars).collect()
    };
    (head, tail)
}

fn push_reason(reasons: &mut Vec<String>, reason: &str) {
    if !reasons.iter().any(|existing| existing == reason) {
        reasons.push(reason.to_string());
    }
}

pub(crate) fn compute_verification_freshness(
    receipt: &VerificationReceipt,
    operations: &[OperationAssessmentInput],
    current_fingerprint: Option<&str>,
) -> (String, Vec<String>) {
    let mut reasons = Vec::new();
    if receipt.evidence_kind == "user_attested" {
        reasons.push("user_attested".to_string());
        return ("unknown".to_string(), reasons);
    }
    if receipt.evidence_kind != "observed_exit" {
        let reason = match receipt.evidence_kind.as_str() {
            "timed_out" => "timed_out",
            "cancelled" => "cancelled",
            "unknown" => "outcome_unknown",
            _ => "evidence_unavailable",
        };
        reasons.push(reason.to_string());
        return ("unknown".to_string(), reasons);
    }
    if !receipt.execution.termination_confirmed {
        push_reason(&mut reasons, "termination_unconfirmed");
    }
    if receipt.execution.cancelled {
        push_reason(&mut reasons, "cancelled");
    }
    if receipt.execution.timed_out {
        push_reason(&mut reasons, "timed_out");
    }
    if receipt.execution.execution_state != "succeeded" || receipt.execution.exit_code != Some(0) {
        push_reason(&mut reasons, "execution_not_successful");
    }
    if !is_qualifying_verification_kind(&receipt.command.kind, &receipt.command.kind_confidence) {
        push_reason(&mut reasons, "non_verification_command");
    }
    if receipt.output.stdout_truncated
        || receipt.output.stderr_truncated
        || receipt.output.omitted_output
    {
        push_reason(&mut reasons, "output_truncated");
    }
    if let Some(parser) = receipt.parser.as_ref() {
        if parser.truncated_input {
            push_reason(&mut reasons, "parser_truncated_input");
        }
        if parser.confidence == "low" {
            push_reason(&mut reasons, "parser_low_confidence");
        }
        if parser.failed > 0 {
            push_reason(&mut reasons, "parser_failed_tests");
        }
        if parser.passed.saturating_add(parser.failed) <= 0 {
            push_reason(&mut reasons, "parser_no_tests");
        }
    }
    if !reasons.is_empty() {
        return ("unknown".to_string(), reasons);
    }

    let Some(current_fingerprint) = current_fingerprint else {
        return (
            "unknown".to_string(),
            vec!["fingerprint_unavailable".to_string()],
        );
    };
    let Some(after_fingerprint) = receipt.fingerprint_after.as_deref() else {
        return (
            "unknown".to_string(),
            vec!["fingerprint_unavailable".to_string()],
        );
    };
    let Some(before_fingerprint) = receipt.fingerprint_before.as_deref() else {
        return (
            "unknown".to_string(),
            vec!["fingerprint_unavailable".to_string()],
        );
    };

    let mut stale_reasons = Vec::new();
    if before_fingerprint != after_fingerprint {
        stale_reasons.push("workspace_changed_during_verification".to_string());
    }
    let mut mutation_during = false;
    let mut mutation_after = false;
    if let (Some(started_at), Some(finished_at)) =
        (receipt.execution.started_at, receipt.execution.finished_at)
    {
        for operation in operations {
            if operation.execution_state != "succeeded" {
                continue;
            }
            let Some(operation_finished_at) = operation.finished_at else {
                continue;
            };
            if operation_finished_at > finished_at {
                mutation_after = true;
            } else if operation_finished_at > started_at {
                mutation_during = true;
            }
        }
    }
    if mutation_during {
        stale_reasons.push("mutation_during_verification".to_string());
    }
    if mutation_after {
        stale_reasons.push("mutation_after_verification".to_string());
    }
    if after_fingerprint != current_fingerprint {
        stale_reasons.push("workspace_changed_since_verification".to_string());
    }
    if stale_reasons.is_empty() {
        ("fresh".to_string(), stale_reasons)
    } else {
        ("stale".to_string(), stale_reasons)
    }
}

pub(crate) fn refresh_receipt_freshness(
    receipt: &mut VerificationReceipt,
    operations: &[OperationAssessmentInput],
    current_fingerprint: Option<&str>,
) {
    let (freshness, stale_reasons) =
        compute_verification_freshness(receipt, operations, current_fingerprint);
    receipt.freshness = freshness;
    receipt.stale_reasons = stale_reasons;
    receipt.fingerprint_coverage =
        if receipt.fingerprint_after.is_some() && current_fingerprint.is_some() {
            "bounded".to_string()
        } else {
            "unavailable".to_string()
        };
}

fn effective_evidence_kind(
    execution_state: &str,
    verification_state: &str,
    receipt_evidence: Option<&str>,
) -> String {
    if execution_state == "unknown" {
        if verification_state == "verified" {
            return "user_attested".to_string();
        }
        if receipt_evidence == Some("user_attested") {
            return "unknown".to_string();
        }
    }
    if let Some(evidence) = receipt_evidence {
        return evidence.to_string();
    }
    match execution_state {
        "succeeded" => "observed_exit".to_string(),
        "failed" => "observed_exit".to_string(),
        "timed_out" => "timed_out".to_string(),
        "cancelled" => "cancelled".to_string(),
        _ => "unknown".to_string(),
    }
}

struct PreparedEvidence {
    summary: VerificationEvidenceSummary,
    attested: bool,
    verification_kind: bool,
    qualifying_kind: bool,
    failed_verification: bool,
    stale_verification: bool,
}

fn prepare_command_evidence(
    command: &CompletionCommandInput,
    operations: &[OperationAssessmentInput],
    current_fingerprint: Option<&str>,
) -> Option<PreparedEvidence> {
    let mut receipt = command.receipt.as_ref()?.clone();
    if receipt.identity.command_id.is_empty() {
        receipt.identity.command_id = command.id.clone();
    }
    receipt.execution.execution_state = command.execution_state.clone();
    receipt.evidence_kind = effective_evidence_kind(
        &command.execution_state,
        &command.verification_state,
        Some(receipt.evidence_kind.as_str()),
    );
    if command.execution_state == "unknown" {
        receipt.execution.exit_code = None;
        receipt.execution.cancelled = false;
        receipt.execution.timed_out = false;
    }
    refresh_receipt_freshness(&mut receipt, operations, current_fingerprint);
    if receipt.evidence_kind == "user_attested" {
        push_reason(&mut receipt.stale_reasons, "user_attested");
        receipt.freshness = "unknown".to_string();
    }
    let summary = VerificationEvidenceSummary {
        command_id: command.id.clone(),
        command_display: receipt.command.command_display.clone(),
        kind: receipt.command.kind.clone(),
        kind_confidence: receipt.command.kind_confidence.clone(),
        execution_state: receipt.execution.execution_state.clone(),
        exit_code: receipt.execution.exit_code,
        evidence_kind: receipt.evidence_kind.clone(),
        parser: receipt.parser.clone(),
        freshness: receipt.freshness.clone(),
        stale_reasons: receipt.stale_reasons.clone(),
        finished_at: receipt.execution.finished_at.or(command.finished_at),
    };
    let attested = command.execution_state == "unknown"
        && (command.verification_state == "verified"
            || matches!(
                command.verification_outcome.as_deref(),
                Some("completed" | "not_applied")
            )
            || receipt.evidence_kind == "user_attested");
    let verification_kind = is_verification_kind(&receipt.command.kind);
    let qualifying_kind =
        is_qualifying_verification_kind(&receipt.command.kind, &receipt.command.kind_confidence);
    let failed_verification = verification_kind
        && (receipt.execution.execution_state == "failed"
            || (receipt.evidence_kind == "observed_exit"
                && matches!(receipt.execution.exit_code, Some(code) if code != 0)));
    let stale_verification = verification_kind && receipt.freshness == "stale";
    Some(PreparedEvidence {
        summary,
        attested,
        verification_kind,
        qualifying_kind,
        failed_verification,
        stale_verification,
    })
}

pub(crate) fn assess_completion(input: &CompletionInput) -> CompletionAssessment {
    let mut succeeded_operations = 0i64;
    let mut failed_operations = 0i64;
    let mut rejected_operations = 0i64;
    let mut unknown_operations = 0i64;
    let mut pending_file_operations = false;
    let mut active_file_operations = false;
    let mut succeeded_operation_times: Vec<i64> = Vec::new();
    for operation in &input.operations {
        match operation.decision_state.as_str() {
            "pending" => pending_file_operations = true,
            "rejected" => rejected_operations += 1,
            "cancelled" => {}
            "approved" => match operation.execution_state.as_str() {
                "succeeded" => {
                    succeeded_operations += 1;
                    if let Some(finished_at) = operation.finished_at {
                        succeeded_operation_times.push(finished_at);
                    }
                }
                "failed" => failed_operations += 1,
                "unknown" => unknown_operations += 1,
                "not_started" | "claimed" | "applying_or_starting" | "running" => {
                    active_file_operations = true
                }
                _ => active_file_operations = true,
            },
            _ => active_file_operations = true,
        }
    }

    let mut succeeded_commands = 0i64;
    let mut failed_commands = 0i64;
    let mut rejected_commands = 0i64;
    let mut timed_out_commands = 0i64;
    let mut cancelled_commands = 0i64;
    let mut unknown_commands = 0i64;
    let mut attested_commands = 0i64;
    let mut pending_commands = false;
    let mut active_commands = false;
    let mut execution_failed_commands = false;
    let mut execution_timed_out_commands = false;
    let mut execution_cancelled_commands = false;
    let mut unknown_unverified_commands = false;
    let mut command_outcomes: Vec<(Option<i64>, bool, bool, bool)> = Vec::new();

    for command in &input.commands {
        let attested = command.execution_state == "unknown"
            && (command.verification_state == "verified"
                || command
                    .receipt
                    .as_ref()
                    .is_some_and(|receipt| receipt.evidence_kind == "user_attested"));
        if attested {
            attested_commands += 1;
        }
        let finished_at = command
            .receipt
            .as_ref()
            .and_then(|receipt| receipt.execution.finished_at)
            .or(command.finished_at);
        match command.decision_state.as_str() {
            "pending" => pending_commands = true,
            "rejected" => rejected_commands += 1,
            "cancelled" => cancelled_commands += 1,
            "approved" => match command.execution_state.as_str() {
                "succeeded" => succeeded_commands += 1,
                "failed" => {
                    failed_commands += 1;
                    execution_failed_commands = true;
                    command_outcomes.push((finished_at, true, false, false));
                }
                "timed_out" => {
                    timed_out_commands += 1;
                    execution_timed_out_commands = true;
                    command_outcomes.push((finished_at, false, true, false));
                }
                "cancelled" => {
                    cancelled_commands += 1;
                    execution_cancelled_commands = true;
                    command_outcomes.push((finished_at, false, false, true));
                }
                "unknown" => {
                    unknown_commands += 1;
                    if !attested {
                        unknown_unverified_commands = true;
                    }
                }
                "not_started" | "claimed" | "starting" | "running" => active_commands = true,
                _ => active_commands = true,
            },
            _ => active_commands = true,
        }
    }

    let mut prepared: Vec<PreparedEvidence> = input
        .commands
        .iter()
        .filter_map(|command| {
            prepare_command_evidence(
                command,
                &input.operations,
                input.current_fingerprint.as_deref(),
            )
        })
        .collect();
    prepared.sort_by(|left, right| {
        left.summary
            .finished_at
            .cmp(&right.summary.finished_at)
            .then(left.summary.command_id.cmp(&right.summary.command_id))
    });

    let verification_results: Vec<VerificationEvidenceSummary> = prepared
        .iter()
        .skip(
            prepared
                .len()
                .saturating_sub(MAX_COMPLETION_VERIFICATION_RESULTS),
        )
        .map(|item| item.summary.clone())
        .collect();
    let attested_receipt = prepared.iter().any(|item| item.attested);
    let attested_exists = attested_commands > 0 || attested_receipt;
    let fresh_successes: Vec<&PreparedEvidence> = prepared
        .iter()
        .filter(|item| {
            item.qualifying_kind
                && item.summary.freshness == "fresh"
                && item.summary.execution_state == "succeeded"
                && item.summary.exit_code == Some(0)
                && item.summary.evidence_kind == "observed_exit"
        })
        .collect();
    let failed_verification_exists = prepared.iter().any(|item| item.failed_verification);
    let stale_verification_exists = prepared.iter().any(|item| item.stale_verification);
    let later_failed_or_stale_verification = {
        let latest_fresh_success_finished = fresh_successes
            .iter()
            .filter_map(|item| item.summary.finished_at)
            .max();
        latest_fresh_success_finished.is_some_and(|latest| {
            prepared.iter().any(|item| {
                item.summary
                    .finished_at
                    .is_some_and(|finished_at| finished_at > latest)
                    && (item.failed_verification || item.stale_verification)
            })
        })
    };
    let fresh_success_times: Vec<i64> = fresh_successes
        .iter()
        .filter_map(|item| item.summary.finished_at)
        .collect();

    let mut unsuperseded_failed_command = false;
    let mut unsuperseded_timed_out_command = false;
    let mut unsuperseded_cancelled_command = false;
    for (finished_at, failed, timed_out, cancelled) in &command_outcomes {
        let superseded = finished_at.is_some_and(|offending_finished_at| {
            succeeded_operation_times.iter().any(|operation_finished| {
                *operation_finished > offending_finished_at
                    && fresh_success_times
                        .iter()
                        .any(|success_finished| success_finished > operation_finished)
            })
        });
        if superseded {
            continue;
        }
        if *failed {
            unsuperseded_failed_command = true;
        }
        if *timed_out {
            unsuperseded_timed_out_command = true;
        }
        if *cancelled {
            unsuperseded_cancelled_command = true;
        }
    }

    let observed_evidence = succeeded_operations > 0
        || prepared.iter().any(|item| {
            matches!(
                item.summary.evidence_kind.as_str(),
                "observed_exit" | "timed_out" | "cancelled"
            )
        })
        || succeeded_commands > 0;
    let unresolved_blockers = pending_file_operations
        || active_file_operations
        || unknown_operations > 0
        || pending_commands
        || active_commands
        || unknown_unverified_commands;
    let unsuperseded_offending = unsuperseded_failed_command
        || unsuperseded_timed_out_command
        || unsuperseded_cancelled_command
        || unknown_unverified_commands;

    let mut blockers = Vec::new();
    if pending_file_operations {
        blockers.push("pending_file_operations".to_string());
    }
    if active_file_operations {
        blockers.push("active_file_operations".to_string());
    }
    if unknown_operations > 0 {
        blockers.push("unknown_file_operations".to_string());
    }
    if failed_operations > 0 {
        blockers.push("failed_file_operations".to_string());
    }
    if pending_commands {
        blockers.push("pending_commands".to_string());
    }
    if active_commands {
        blockers.push("active_commands".to_string());
    }
    if unsuperseded_failed_command {
        blockers.push("failed_commands".to_string());
    }
    if unsuperseded_timed_out_command {
        blockers.push("timed_out_commands".to_string());
    }
    if unsuperseded_cancelled_command {
        blockers.push("cancelled_commands".to_string());
    }
    if unknown_unverified_commands {
        blockers.push("unknown_commands".to_string());
    }
    if attested_exists {
        blockers.push("user_attested_evidence".to_string());
    }
    if stale_verification_exists {
        blockers.push("stale_verification".to_string());
    }
    if later_failed_or_stale_verification {
        blockers.push("later_failed_or_stale_verification".to_string());
    }
    if prepared.iter().any(|item| {
        item.verification_kind
            && item
                .summary
                .stale_reasons
                .iter()
                .any(|reason| reason == "fingerprint_unavailable")
    }) {
        blockers.push("fingerprint_unavailable".to_string());
    }

    let mut stale_reasons = Vec::new();
    for item in &prepared {
        for reason in &item.summary.stale_reasons {
            push_reason(&mut stale_reasons, reason);
        }
    }

    let verification_confirmed = !fresh_successes.is_empty()
        && !unresolved_blockers
        && failed_operations == 0
        && !attested_exists
        && !unsuperseded_offending
        && !later_failed_or_stale_verification;

    let partially_verified = if failed_verification_exists || stale_verification_exists {
        true
    } else if observed_evidence
        && (attested_exists
            || unknown_operations > 0
            || unknown_unverified_commands
            || failed_operations > 0
            || unresolved_blockers
            || unsuperseded_failed_command
            || unsuperseded_timed_out_command
            || unsuperseded_cancelled_command)
    {
        true
    } else {
        !fresh_successes.is_empty()
    };

    let execution_confirmed = succeeded_operations > 0
        && failed_operations == 0
        && !unresolved_blockers
        && !execution_failed_commands
        && !execution_timed_out_commands
        && !execution_cancelled_commands
        && fresh_successes.is_empty();

    let kind = if verification_confirmed {
        "verification_confirmed"
    } else if partially_verified {
        "partially_verified"
    } else if execution_confirmed {
        "execution_confirmed"
    } else {
        "unverified"
    };

    CompletionAssessment {
        kind: kind.to_string(),
        reported_summary: input.reported_summary.clone(),
        execution_summary: CompletionExecutionSummary {
            succeeded_operations,
            failed_operations,
            rejected_operations,
            unknown_operations,
            succeeded_commands,
            failed_commands,
            rejected_commands,
            timed_out_commands,
            cancelled_commands,
            unknown_commands,
            attested_commands,
        },
        verification_results,
        stale_reasons,
        blockers,
        assessed_at: input.assessed_at,
        run_version: input.run_version,
        checkpoint_seq: input.checkpoint_seq,
        workspace_fingerprint_at_assessment: input.current_fingerprint.clone(),
        fingerprint_coverage: if input.current_fingerprint.is_some() {
            "bounded".to_string()
        } else {
            "unavailable".to_string()
        },
    }
}

pub(crate) fn build_verification_summary(receipts: &[VerificationReceipt]) -> VerificationSummary {
    let mut chronological: Vec<VerificationReceipt> = receipts.to_vec();
    chronological.sort_by(|left, right| {
        left.execution
            .finished_at
            .cmp(&right.execution.finished_at)
            .then(left.identity.command_id.cmp(&right.identity.command_id))
    });
    if chronological.len() > MAX_VERIFICATION_RECEIPTS {
        chronological = chronological.split_off(chronological.len() - MAX_VERIFICATION_RECEIPTS);
    }
    let current_receipt = chronological.last().cloned();
    let qualifying_receipts: Vec<&VerificationReceipt> = chronological
        .iter()
        .filter(|receipt| {
            is_qualifying_verification_kind(&receipt.command.kind, &receipt.command.kind_confidence)
        })
        .collect();
    let latest_qualifying = qualifying_receipts.last().copied();
    let status = if chronological.is_empty() {
        "none".to_string()
    } else if qualifying_receipts.is_empty() {
        "unverified".to_string()
    } else {
        let latest = latest_qualifying.expect("qualifying receipts are not empty");
        let fresh_success_exists = qualifying_receipts.iter().any(|receipt| {
            receipt.freshness == "fresh"
                && receipt.evidence_kind == "observed_exit"
                && receipt.execution.execution_state == "succeeded"
                && receipt.execution.exit_code == Some(0)
        });
        let observed_exists = chronological.iter().any(|receipt| {
            matches!(
                receipt.evidence_kind.as_str(),
                "observed_exit" | "timed_out" | "cancelled"
            )
        });
        if latest.freshness == "stale" {
            "stale".to_string()
        } else if latest.evidence_kind == "observed_exit"
            && (latest.execution.execution_state == "failed"
                || matches!(latest.execution.exit_code, Some(code) if code != 0))
        {
            "failed".to_string()
        } else if latest.freshness == "fresh"
            && latest.evidence_kind == "observed_exit"
            && latest.execution.execution_state == "succeeded"
            && latest.execution.exit_code == Some(0)
        {
            "passed".to_string()
        } else if fresh_success_exists || observed_exists {
            "partial".to_string()
        } else {
            "unverified".to_string()
        }
    };
    let stale_reasons = latest_qualifying
        .map(|receipt| receipt.stale_reasons.clone())
        .or_else(|| {
            current_receipt
                .as_ref()
                .map(|receipt| receipt.stale_reasons.clone())
        })
        .unwrap_or_default();
    VerificationSummary {
        status,
        receipts: chronological,
        current_receipt,
        stale_reasons,
    }
}

fn hydrate_output_previews(
    receipt: &mut VerificationReceipt,
    stdout: Option<&str>,
    stderr: Option<&str>,
    command_output_truncated: bool,
    hydrate_from_persisted: bool,
) {
    if hydrate_from_persisted {
        let stdout_text = crate::output_redaction::redact_sensitive_output(stdout.unwrap_or(""));
        let stderr_text = crate::output_redaction::redact_sensitive_output(stderr.unwrap_or(""));
        let (stdout_head, stdout_tail) = head_tail_preview(&stdout_text, OUTPUT_PREVIEW_CHARS);
        let (stderr_head, stderr_tail) = head_tail_preview(&stderr_text, OUTPUT_PREVIEW_CHARS);
        receipt.output.stdout_head = stdout_head;
        receipt.output.stdout_tail = stdout_tail;
        receipt.output.stderr_head = stderr_head;
        receipt.output.stderr_tail = stderr_tail;
        if receipt.output.stdout_chars == 0 && !stdout_text.is_empty() {
            receipt.output.stdout_chars = stdout_text.chars().count() as i64;
        }
        if receipt.output.stderr_chars == 0 && !stderr_text.is_empty() {
            receipt.output.stderr_chars = stderr_text.chars().count() as i64;
        }
    }
    if receipt.output.stdout_truncated || receipt.output.stderr_truncated {
        receipt.output.omitted_output = true;
    } else if command_output_truncated && !hydrate_from_persisted {
        receipt.output.omitted_output = true;
    }
    receipt.output.output_preview_version = OUTPUT_PREVIEW_VERSION.to_string();
}

fn receipt_from_event_metadata(raw: &str) -> Option<VerificationReceipt> {
    if let Ok(receipt) = serde_json::from_str::<VerificationReceipt>(raw) {
        return Some(receipt);
    }
    let value: Value = serde_json::from_str(raw).ok()?;
    let candidate = value.get("receipt")?;
    serde_json::from_value::<VerificationReceipt>(candidate.clone()).ok()
}

fn fallback_receipt(row: &CommandRowForReceipt) -> VerificationReceipt {
    let arguments = serde_json::from_str::<Vec<String>>(&row.arguments_json).unwrap_or_default();
    let (kind, kind_confidence) = classify_command_kind(&row.program, &arguments);
    let command_display = sanitize_command_display(&row.program, &arguments);
    let stdout_text = row.stdout.as_deref().unwrap_or("");
    let stderr_text = row.stderr.as_deref().unwrap_or("");
    let evidence_kind = if row.execution_state == "unknown" && row.verification_state == "verified"
    {
        "user_attested".to_string()
    } else {
        match row.execution_state.as_str() {
            "succeeded" => "observed_exit".to_string(),
            "failed" if row.exit_code.is_some() => "observed_exit".to_string(),
            "timed_out" => "timed_out".to_string(),
            "cancelled" => "cancelled".to_string(),
            _ => "unknown".to_string(),
        }
    };
    let cancelled = row.execution_state == "cancelled";
    let timed_out = row.execution_state == "timed_out";
    let duration_ms = row
        .started_at
        .zip(row.finished_at)
        .map(|(started, finished)| (finished - started).max(0));
    let mut receipt = VerificationReceipt {
        identity: VerificationIdentity {
            command_id: row.id.clone(),
            run_id: row.run_id.clone(),
            model_request_id: row.model_request_id.clone(),
            checkpoint_seq: row.checkpoint_seq,
            model_turn_index: row.model_turn_index,
            tool_call_id: row.tool_call_id.clone(),
            origin_kind: row.origin_kind.clone(),
            execution_attempt_id: row.execution_attempt_id.clone(),
        },
        command: VerificationCommand {
            command_display,
            cwd_relative: row.cwd_relative.clone(),
            risk_level: row.risk_level.clone(),
            timeout_seconds: row.timeout_seconds,
            kind: kind.to_string(),
            kind_confidence: kind_confidence.to_string(),
        },
        execution: VerificationExecution {
            execution_state: row.execution_state.clone(),
            exit_code: row.exit_code.map(i64::from),
            termination_confirmed: row.termination_confirmed,
            cancelled,
            timed_out,
            started_at: row.started_at,
            finished_at: row.finished_at,
            duration_ms,
        },
        output: VerificationOutputPreview {
            stdout_chars: stdout_text.chars().count() as i64,
            stderr_chars: stderr_text.chars().count() as i64,
            stdout_truncated: row.output_truncated,
            stderr_truncated: row.output_truncated,
            stdout_head: String::new(),
            stdout_tail: String::new(),
            stderr_head: String::new(),
            stderr_tail: String::new(),
            omitted_output: row.output_truncated,
            output_preview_version: OUTPUT_PREVIEW_VERSION.to_string(),
        },
        parser: None,
        fingerprint_before: row.pre_execution_fingerprint.clone(),
        fingerprint_after: None,
        fingerprint_coverage: "unavailable".to_string(),
        freshness: "unknown".to_string(),
        stale_reasons: Vec::new(),
        evidence_kind,
    };
    if row.execution_state == "unknown" {
        receipt.execution.exit_code = None;
        receipt.execution.cancelled = false;
        receipt.execution.timed_out = false;
    }
    receipt
}

struct CommandRowForReceipt {
    id: String,
    run_id: String,
    model_request_id: String,
    checkpoint_seq: i64,
    model_turn_index: i64,
    origin_kind: String,
    tool_call_id: Option<String>,
    program: String,
    arguments_json: String,
    cwd_relative: String,
    risk_level: String,
    timeout_seconds: i64,
    decision_state: String,
    execution_state: String,
    execution_attempt_id: Option<String>,
    started_at: Option<i64>,
    finished_at: Option<i64>,
    exit_code: Option<i32>,
    output_truncated: bool,
    stdout: Option<String>,
    stderr: Option<String>,
    termination_confirmed: bool,
    verification_state: String,
    verification_outcome: Option<String>,
    pre_execution_fingerprint: Option<String>,
    result_json: Option<String>,
}

const LOAD_COMMAND_SQL: &str = "SELECT id, run_id, model_request_id, checkpoint_seq,
        model_turn_index, origin_kind, tool_call_id, program, arguments_json, cwd_relative,
        risk_level, timeout_seconds, decision_state, execution_state, execution_attempt_id,
        started_at, finished_at, exit_code, output_truncated, stdout, stderr,
        termination_confirmed, verification_state, verification_outcome,
        pre_execution_fingerprint, result_json
 FROM agent_command_operations
 WHERE run_id = ?1
 ORDER BY created_at ASC, rowid ASC";

fn load_command_rows(
    connection: &Connection,
    run_id: &str,
) -> rusqlite::Result<Vec<CommandRowForReceipt>> {
    let mut statement = connection.prepare(LOAD_COMMAND_SQL)?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok(CommandRowForReceipt {
                id: row.get(0)?,
                run_id: row.get(1)?,
                model_request_id: row.get(2)?,
                checkpoint_seq: row.get(3)?,
                model_turn_index: row.get(4)?,
                origin_kind: row.get(5)?,
                tool_call_id: row.get(6)?,
                program: row.get(7)?,
                arguments_json: row.get(8)?,
                cwd_relative: row.get(9)?,
                risk_level: row.get(10)?,
                timeout_seconds: row.get(11)?,
                decision_state: row.get(12)?,
                execution_state: row.get(13)?,
                execution_attempt_id: row.get(14)?,
                started_at: row.get(15)?,
                finished_at: row.get(16)?,
                exit_code: row.get(17)?,
                output_truncated: row.get::<_, i64>(18)? != 0,
                stdout: row.get(19)?,
                stderr: row.get(20)?,
                termination_confirmed: row.get::<_, i64>(21)? != 0,
                verification_state: row.get(22)?,
                verification_outcome: row.get(23)?,
                pre_execution_fingerprint: row.get(24)?,
                result_json: row.get(25)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn latest_receipt_event(
    connection: &Connection,
    operation_id: &str,
) -> rusqlite::Result<Option<String>> {
    connection
        .query_row(
            "SELECT metadata_json FROM agent_command_events
             WHERE operation_id = ?1 AND event_type = 'receipt_recorded'
             ORDER BY created_at DESC, rowid DESC
             LIMIT 1",
            params![operation_id],
            |row| row.get::<_, Option<String>>(0),
        )
        .optional()
        .map(Option::flatten)
}

pub(crate) fn load_run_verification(
    connection: &Connection,
    run_id: &str,
    current_fingerprint: Option<&str>,
) -> rusqlite::Result<LoadedRunVerification> {
    let mut operation_statement = connection.prepare(
        "SELECT decision_state, execution_state, finished_at
         FROM agent_pending_operations
         WHERE run_id = ?1
         ORDER BY created_at ASC, rowid ASC",
    )?;
    let operations: Vec<OperationAssessmentInput> = operation_statement
        .query_map(params![run_id], |row| {
            Ok(OperationAssessmentInput {
                decision_state: row.get(0)?,
                execution_state: row.get(1)?,
                finished_at: row.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let rows = load_command_rows(connection, run_id)?;
    let mut commands = Vec::with_capacity(rows.len());
    let mut receipts = Vec::new();
    for row in rows {
        let terminal = matches!(
            row.execution_state.as_str(),
            "succeeded" | "failed" | "cancelled" | "timed_out" | "unknown"
        );
        let receipt = if terminal {
            let mut from_metadata = row
                .result_json
                .as_deref()
                .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
                .and_then(|value| value.get("verificationReceipt").cloned())
                .and_then(|value| serde_json::from_value::<VerificationReceipt>(value).ok());
            let mut hydrate_from_persisted = from_metadata.is_some();
            if from_metadata.is_none() {
                from_metadata = latest_receipt_event(connection, &row.id)?
                    .as_deref()
                    .and_then(receipt_from_event_metadata);
                hydrate_from_persisted = from_metadata.is_some();
            }
            let mut receipt = match from_metadata {
                Some(mut receipt) => {
                    receipt.identity.command_id = row.id.clone();
                    receipt.identity.run_id = row.run_id.clone();
                    receipt.identity.model_request_id = row.model_request_id.clone();
                    receipt.identity.checkpoint_seq = row.checkpoint_seq;
                    receipt.identity.model_turn_index = row.model_turn_index;
                    receipt.identity.tool_call_id = row.tool_call_id.clone();
                    receipt.identity.origin_kind = row.origin_kind.clone();
                    receipt.identity.execution_attempt_id = row.execution_attempt_id.clone();
                    receipt.execution.execution_state = row.execution_state.clone();
                    receipt.execution.cancelled = row.execution_state == "cancelled";
                    receipt.execution.timed_out = row.execution_state == "timed_out";
                    receipt.execution.termination_confirmed = row.termination_confirmed;
                    receipt.execution.finished_at =
                        row.finished_at.or(receipt.execution.finished_at);
                    receipt.evidence_kind = effective_evidence_kind(
                        &row.execution_state,
                        &row.verification_state,
                        Some(receipt.evidence_kind.as_str()),
                    );
                    if row.execution_state == "unknown" {
                        receipt.execution.exit_code = None;
                        receipt.execution.cancelled = false;
                        receipt.execution.timed_out = false;
                    }
                    if receipt.fingerprint_before.is_none() {
                        receipt.fingerprint_before = row.pre_execution_fingerprint.clone();
                    }
                    receipt
                }
                None => fallback_receipt(&row),
            };
            hydrate_output_previews(
                &mut receipt,
                row.stdout.as_deref(),
                row.stderr.as_deref(),
                row.output_truncated,
                hydrate_from_persisted,
            );
            refresh_receipt_freshness(&mut receipt, &operations, current_fingerprint);
            if receipt.evidence_kind == "user_attested" {
                receipt.freshness = "unknown".to_string();
                push_reason(&mut receipt.stale_reasons, "user_attested");
            }
            receipts.push(receipt.clone());
            Some(receipt)
        } else {
            None
        };
        commands.push(CompletionCommandInput {
            id: row.id,
            decision_state: row.decision_state,
            execution_state: row.execution_state,
            verification_state: row.verification_state,
            verification_outcome: row.verification_outcome,
            finished_at: row.finished_at,
            receipt,
        });
    }
    receipts.sort_by(|left, right| {
        left.execution
            .finished_at
            .cmp(&right.execution.finished_at)
            .then(left.identity.command_id.cmp(&right.identity.command_id))
    });
    Ok(LoadedRunVerification {
        receipts,
        operations,
        commands,
    })
}

pub(crate) fn load_latest_completion(
    connection: &Connection,
    run_id: &str,
) -> rusqlite::Result<Option<CompletionAssessment>> {
    let payload: Option<Option<String>> = connection
        .query_row(
            "SELECT payload_json FROM agent_state_events
             WHERE run_id = ?1 AND event_kind = 'run_completion_assessed'
             ORDER BY run_version DESC, created_at DESC, rowid DESC
             LIMIT 1",
            params![run_id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(Some(raw)) = payload else {
        return Ok(None);
    };
    Ok(serde_json::from_str::<CompletionAssessment>(&raw).ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn args(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| value.to_string()).collect()
    }

    #[allow(clippy::too_many_arguments)]
    fn receipt(
        id: &str,
        kind: &str,
        kind_confidence: &str,
        execution_state: &str,
        exit_code: Option<i64>,
        evidence_kind: &str,
        fingerprint_after: Option<&str>,
        started_at: Option<i64>,
        finished_at: Option<i64>,
    ) -> VerificationReceipt {
        VerificationReceipt {
            identity: VerificationIdentity {
                command_id: id.to_string(),
                run_id: "run-1".to_string(),
                model_request_id: "request-1".to_string(),
                checkpoint_seq: 1,
                model_turn_index: 1,
                tool_call_id: Some(format!("call-{id}")),
                origin_kind: "native_tool_call".to_string(),
                execution_attempt_id: Some(format!("attempt-{id}")),
            },
            command: VerificationCommand {
                command_display: format!("{kind} command"),
                cwd_relative: String::new(),
                risk_level: "medium".to_string(),
                timeout_seconds: 120,
                kind: kind.to_string(),
                kind_confidence: kind_confidence.to_string(),
            },
            execution: VerificationExecution {
                execution_state: execution_state.to_string(),
                exit_code,
                termination_confirmed: true,
                cancelled: execution_state == "cancelled",
                timed_out: execution_state == "timed_out",
                started_at,
                finished_at,
                duration_ms: started_at
                    .zip(finished_at)
                    .map(|(started, finished)| (finished - started).max(0)),
            },
            output: VerificationOutputPreview {
                stdout_chars: 0,
                stderr_chars: 0,
                stdout_truncated: false,
                stderr_truncated: false,
                stdout_head: String::new(),
                stdout_tail: String::new(),
                stderr_head: String::new(),
                stderr_tail: String::new(),
                omitted_output: false,
                output_preview_version: OUTPUT_PREVIEW_VERSION.to_string(),
            },
            parser: None,
            fingerprint_before: fingerprint_after.map(str::to_string),
            fingerprint_after: fingerprint_after.map(str::to_string),
            fingerprint_coverage: if fingerprint_after.is_some() {
                "bounded".to_string()
            } else {
                "unavailable".to_string()
            },
            freshness: "unknown".to_string(),
            stale_reasons: Vec::new(),
            evidence_kind: evidence_kind.to_string(),
        }
    }

    fn fresh_test_receipt(id: &str, finished_at: i64) -> VerificationReceipt {
        receipt(
            id,
            "test",
            "high",
            "succeeded",
            Some(0),
            "observed_exit",
            Some("fp-current"),
            Some(finished_at - 20),
            Some(finished_at),
        )
    }

    fn refreshed(mut receipt: VerificationReceipt) -> VerificationReceipt {
        refresh_receipt_freshness(&mut receipt, &[], Some("fp-current"));
        receipt
    }

    fn command(
        id: &str,
        decision_state: &str,
        execution_state: &str,
        receipt: Option<VerificationReceipt>,
    ) -> CompletionCommandInput {
        CompletionCommandInput {
            id: id.to_string(),
            decision_state: decision_state.to_string(),
            execution_state: execution_state.to_string(),
            verification_state: if matches!(execution_state, "unknown") {
                "required".to_string()
            } else {
                "not_required".to_string()
            },
            verification_outcome: None,
            finished_at: receipt
                .as_ref()
                .and_then(|receipt| receipt.execution.finished_at),
            receipt,
        }
    }

    fn operation(
        decision_state: &str,
        execution_state: &str,
        finished_at: Option<i64>,
    ) -> OperationAssessmentInput {
        OperationAssessmentInput {
            decision_state: decision_state.to_string(),
            execution_state: execution_state.to_string(),
            finished_at,
        }
    }

    fn completion_input(
        operations: Vec<OperationAssessmentInput>,
        commands: Vec<CompletionCommandInput>,
    ) -> CompletionInput {
        CompletionInput {
            reported_summary: "Model summary".to_string(),
            assessed_at: 10_000,
            run_version: 7,
            checkpoint_seq: 3,
            current_fingerprint: Some("fp-current".to_string()),
            operations,
            commands,
        }
    }

    #[test]
    fn parser_matches_shared_fixtures() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../packages/agent-core/src/verification-parser-fixtures.json"
        );
        let raw = std::fs::read_to_string(path).expect("fixture file");
        let fixtures: Vec<Value> = serde_json::from_str(&raw).expect("fixture json");
        assert!(!fixtures.is_empty());
        for fixture in fixtures {
            let id = fixture["id"].as_str().expect("fixture id");
            let input = fixture["input"].as_str().expect("fixture input");
            let truncated = fixture["truncated"].as_bool().expect("fixture truncated");
            let expected = &fixture["expected"];
            let parsed = parse_test_summary(input, truncated);
            if expected.is_null() {
                assert!(
                    parsed.is_none(),
                    "fixture {id} expected None, got {parsed:?}"
                );
            } else {
                let expected: ParsedTestSummary =
                    serde_json::from_value(expected.clone()).expect("expected summary");
                assert_eq!(parsed, Some(expected), "fixture {id}");
            }
        }
    }

    #[test]
    fn parser_strips_ansi_and_keeps_failure_names() {
        let output = "\u{1b}[31mFAILED tests/test_a.py::test_one - boom\u{1b}[0m\n\u{1b}[32m=== 1 passed, 1 failed in 0.10s ===\u{1b}[0m\n";
        let parsed = parse_test_summary(output, false).expect("pytest parse");
        assert_eq!(parsed.framework, "pytest");
        assert_eq!(parsed.passed, 1);
        assert_eq!(parsed.failed, 1);
        assert_eq!(parsed.failure_names, vec!["tests/test_a.py::test_one"]);
        assert_eq!(parsed.confidence, "high");
    }

    #[test]
    fn parser_handles_pytest_fallback_and_vitest_truncation_low_confidence() {
        let fallback =
            parse_test_summary("3 passed, 1 failed in 0.25s\n", false).expect("fallback");
        assert_eq!(fallback.framework, "pytest");
        assert_eq!(fallback.passed, 3);
        assert_eq!(fallback.failed, 1);
        assert_eq!(fallback.confidence, "medium");
        let truncated = parse_test_summary("Tests  2 passed (2)\n", true).expect("truncated");
        assert_eq!(truncated.framework, "vitest");
        assert_eq!(truncated.confidence, "low");
        assert!(truncated.truncated_input);
    }

    #[test]
    fn parser_detects_production_omitted_marker_without_truncation_flag() {
        let characters = parse_test_summary(
            "[... output omitted: 800 characters ...]\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out;\n",
            false,
        )
        .expect("characters marker parse");
        assert_eq!(characters.confidence, "low");
        assert!(characters.truncated_input);
        let bytes = parse_test_summary(
            "[... output omitted: 800 bytes ...]\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out;\n",
            false,
        )
        .expect("bytes marker parse");
        assert_eq!(bytes.confidence, "low");
        assert!(bytes.truncated_input);
    }

    #[test]
    fn classifies_known_command_kinds_and_watch_modes() {
        assert_eq!(
            classify_command_kind("cargo", &args(&["test"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["build"])),
            ("build", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["check"])),
            ("typecheck", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["clippy"])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["fmt", "--check"])),
            ("format", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["fmt"])),
            ("unknown", "low")
        );
        assert_eq!(
            classify_command_kind("go", &args(&["test", "./..."])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("go", &args(&["build"])),
            ("build", "high")
        );
        assert_eq!(
            classify_command_kind("go", &args(&["vet", "./..."])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("pytest", &args(&["tests"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("python", &args(&["-m", "pytest"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("python", &args(&["-m", "unittest"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["--filter", "web", "test"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["-F", "web", "run", "build"])),
            ("build", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["lint"])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["typecheck"])),
            ("typecheck", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["format:check"])),
            ("format", "high")
        );
        assert_eq!(
            classify_command_kind("pnpm", &args(&["custom"])),
            ("unknown", "low")
        );
        assert_eq!(
            classify_command_kind("npm", &args(&["--workspace", "app", "run", "test:unit"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("npm", &args(&["test"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("npm", &args(&["run", "build"])),
            ("build", "high")
        );
        assert_eq!(
            classify_command_kind("yarn", &args(&["workspace", "app", "lint"])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("yarn", &args(&["workspace", "app", "run", "type-check"])),
            ("typecheck", "high")
        );
        assert_eq!(
            classify_command_kind("yarn", &args(&["build"])),
            ("build", "high")
        );
        assert_eq!(
            classify_command_kind("bun", &args(&["run", "test"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("vitest", &args(&["run"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("vitest", &args(&["--watch"])),
            ("unknown", "high")
        );
        assert_eq!(classify_command_kind("jest", &args(&[])), ("test", "high"));
        assert_eq!(
            classify_command_kind("jest", &args(&["--watchAll"])),
            ("unknown", "high")
        );
        assert_eq!(
            classify_command_kind("mocha", &args(&["--watch"])),
            ("unknown", "high")
        );
        assert_eq!(
            classify_command_kind("tsc", &args(&["--noEmit"])),
            ("typecheck", "high")
        );
        assert_eq!(
            classify_command_kind("eslint", &args(&["src"])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("ruff", &args(&["check", "."])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("biome", &args(&["check"])),
            ("lint", "high")
        );
        assert_eq!(
            classify_command_kind("prettier", &args(&["--check", "."])),
            ("format", "high")
        );
        assert_eq!(
            classify_command_kind("black", &args(&["--check", "."])),
            ("format", "high")
        );
        assert_eq!(
            classify_command_kind("node", &args(&["-e", "console.log(1)"])),
            ("unknown", "high")
        );
        assert_eq!(
            classify_command_kind("node", &args(&["script.js"])),
            ("unknown", "low")
        );
        assert_eq!(
            classify_command_kind("custom-tool", &args(&["--flag"])),
            ("unknown", "low")
        );
    }

    #[test]
    fn classifier_rejects_metadata_help_version_and_no_run_flags() {
        let rejected_cases: &[(&str, &[&str])] = &[
            ("cargo", &["test", "--no-run"]),
            ("cargo", &["test", "--", "--list"]),
            ("cargo", &["test", "--help"]),
            ("cargo", &["build", "--version"]),
            ("cargo", &["clippy", "--fix"]),
            ("go", &["test", "-list", "."]),
            ("go", &["test", "-c"]),
            ("pytest", &["--version"]),
            ("pytest", &["-V"]),
            ("pytest", &["--collect-only"]),
            ("pytest", &["--fixtures"]),
            ("python", &["-m", "pytest", "--version"]),
            ("python", &["-m", "pytest", "-V"]),
            ("jest", &["--version"]),
            ("jest", &["-v"]),
            ("jest", &["--listTests"]),
            ("jest", &["--showConfig"]),
            ("vitest", &["run", "--version"]),
            ("vitest", &["run", "--help"]),
            ("mocha", &["--dry-run"]),
            ("tsc", &["--noEmit", "--version"]),
            ("tsc", &["--noEmit", "-v"]),
            ("eslint", &["--version"]),
            ("eslint", &["-v"]),
            ("eslint", &["src", "--fix"]),
            ("eslint", &["--print-config", "file.js"]),
            ("eslint", &["--print-config=package.json"]),
            ("eslint", &["--fix=json"]),
            ("tsc", &["--noEmit", "--showConfig=tsconfig.json"]),
            ("jest", &["--showConfig=true"]),
            ("jest", &["--passWithNoTests"]),
            ("jest", &["--pass-with-no-tests"]),
            ("vitest", &["run", "--passWithNoTests"]),
            ("pnpm", &["exec", "eslint", "--print-config=package.json"]),
            ("go", &["test", "-run", "^$"]),
            ("go", &["test", "-run=^$"]),
            ("ruff", &["check", "--fix", "."]),
            ("ruff", &["check", "--show-settings", "."]),
            ("ruff", &["check", "--show-settings=settings.json", "."]),
            ("biome", &["check", "--write"]),
            ("biome", &["check", "--write=true"]),
            ("pnpm", &["test", "--", "--help"]),
            ("pnpm", &["test", "--version"]),
            ("pnpm", &["test", "-v"]),
            ("npm", &["test", "-V"]),
            ("pnpm", &["lint", "--", "--fix"]),
            ("pnpm", &["test", "--", "--passWithNoTests=false"]),
            ("npm", &["test", "--", "--collect-only"]),
            ("yarn", &["test", "--", "--listTests"]),
        ];
        for (program, arguments) in rejected_cases {
            assert_eq!(
                classify_command_kind(program, &args(arguments)),
                ("unknown", "low"),
                "{program} {arguments:?}"
            );
        }
        assert_eq!(
            classify_command_kind("tsc", &args(&["--noEmit", "--watch"])),
            ("unknown", "high")
        );
        assert_eq!(
            classify_command_kind("pytest", &args(&["-q", "tests"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("cargo", &args(&["test", "-v"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("go", &args(&["test", "-run", "^TestAuth"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("node", &args(&["--test"])),
            ("test", "high")
        );
        assert_eq!(
            classify_command_kind("node", &args(&["-e", "console.log(1)"])),
            ("unknown", "high")
        );
    }

    #[test]
    fn sanitizes_command_display_without_over_redacting_dash_p() {
        let display = sanitize_command_display(
            "node",
            &args(&[
                "--token",
                "sk-abcdefghijklmnopqrstuvwxyz123456",
                "--password=hunter2",
                "--api-key",
                "secret-value",
                "-p",
                "8080",
            ]),
        );
        assert!(display.contains("--token [REDACTED]"));
        assert!(display.contains("--password=[REDACTED]"));
        assert!(display.contains("--api-key [REDACTED]"));
        assert!(display.contains("-p 8080"));
        assert!(!display.contains("hunter2"));
        assert!(!display.contains("secret-value"));
        assert!(!display.contains("sk-abcdefghijklmnopqrstuvwxyz123456"));
    }

    #[test]
    fn previews_are_bounded_head_and_tail() {
        let text = "a".repeat(2000);
        let (head, tail) = head_tail_preview(&text, 100);
        assert_eq!(head.chars().count(), 100);
        assert_eq!(tail.chars().count(), 100);
        let short = "short";
        let (head, tail) = head_tail_preview(short, 100);
        assert_eq!(head, "short");
        assert_eq!(tail, "");
    }

    #[test]
    fn freshness_covers_success_staleness_mutations_and_non_evidence() {
        let fresh = fresh_test_receipt("c1", 150);
        assert_eq!(
            compute_verification_freshness(&fresh, &[], Some("fp-current")),
            ("fresh".to_string(), Vec::<String>::new())
        );

        assert_eq!(
            compute_verification_freshness(&fresh, &[], Some("fp-other")),
            (
                "stale".to_string(),
                vec!["workspace_changed_since_verification".to_string()]
            )
        );

        let later_op = vec![operation("approved", "succeeded", Some(200))];
        let (freshness, reasons) =
            compute_verification_freshness(&fresh, &later_op, Some("fp-current"));
        assert_eq!(freshness, "stale");
        assert_eq!(reasons, vec!["mutation_after_verification"]);

        let during_op = vec![operation("approved", "succeeded", Some(140))];
        let (freshness, reasons) =
            compute_verification_freshness(&fresh, &during_op, Some("fp-current"));
        assert_eq!(freshness, "stale");
        assert_eq!(reasons, vec!["mutation_during_verification"]);

        let before_op = vec![operation("approved", "succeeded", Some(120))];
        assert_eq!(
            compute_verification_freshness(&fresh, &before_op, Some("fp-current")).0,
            "fresh"
        );

        let boundary_op = vec![operation("approved", "succeeded", Some(150))];
        assert_eq!(
            compute_verification_freshness(&fresh, &boundary_op, Some("fp-current")).1,
            vec!["mutation_during_verification"]
        );

        assert_eq!(
            compute_verification_freshness(&fresh, &[], None).1,
            vec!["fingerprint_unavailable"]
        );
        let mut no_after = fresh.clone();
        no_after.fingerprint_after = None;
        assert_eq!(
            compute_verification_freshness(&no_after, &[], Some("fp-current")).1,
            vec!["fingerprint_unavailable"]
        );

        let mut failed = fresh.clone();
        failed.execution.execution_state = "failed".to_string();
        failed.execution.exit_code = Some(1);
        assert_eq!(
            compute_verification_freshness(&failed, &[], Some("fp-current")),
            (
                "unknown".to_string(),
                vec!["execution_not_successful".to_string()]
            )
        );

        let mut unconfirmed = fresh.clone();
        unconfirmed.execution.termination_confirmed = false;
        assert_eq!(
            compute_verification_freshness(&unconfirmed, &[], Some("fp-current")).1,
            vec!["termination_unconfirmed"]
        );

        let mut timed_out = fresh.clone();
        timed_out.execution.timed_out = true;
        assert_eq!(
            compute_verification_freshness(&timed_out, &[], Some("fp-current")).1,
            vec!["timed_out"]
        );
        timed_out.evidence_kind = "timed_out".to_string();
        assert_eq!(
            compute_verification_freshness(&timed_out, &[], Some("fp-current")),
            ("unknown".to_string(), vec!["timed_out".to_string()])
        );

        let mut cancelled = fresh.clone();
        cancelled.execution.cancelled = true;
        assert_eq!(
            compute_verification_freshness(&cancelled, &[], Some("fp-current")).1,
            vec!["cancelled"]
        );
        cancelled.evidence_kind = "cancelled".to_string();
        assert_eq!(
            compute_verification_freshness(&cancelled, &[], Some("fp-current")),
            ("unknown".to_string(), vec!["cancelled".to_string()])
        );

        let mut unknown = fresh.clone();
        unknown.evidence_kind = "unknown".to_string();
        assert_eq!(
            compute_verification_freshness(&unknown, &[], Some("fp-current")),
            ("unknown".to_string(), vec!["outcome_unknown".to_string()])
        );

        let mut attested = fresh.clone();
        attested.evidence_kind = "user_attested".to_string();
        assert_eq!(
            compute_verification_freshness(&attested, &[], Some("fp-current")),
            ("unknown".to_string(), vec!["user_attested".to_string()])
        );

        let mut format = fresh.clone();
        format.command.kind = "format".to_string();
        assert_eq!(
            compute_verification_freshness(&format, &[], Some("fp-current")),
            (
                "unknown".to_string(),
                vec!["non_verification_command".to_string()]
            )
        );

        let mut low_confidence = fresh.clone();
        low_confidence.command.kind_confidence = "low".to_string();
        assert_eq!(
            compute_verification_freshness(&low_confidence, &[], Some("fp-current")),
            (
                "unknown".to_string(),
                vec!["non_verification_command".to_string()]
            )
        );

        let mut changed_during = fresh.clone();
        changed_during.fingerprint_before = Some("fp-earlier".to_string());
        assert_eq!(
            compute_verification_freshness(&changed_during, &[], Some("fp-current")),
            (
                "stale".to_string(),
                vec!["workspace_changed_during_verification".to_string()]
            )
        );

        let mut missing_before = fresh.clone();
        missing_before.fingerprint_before = None;
        assert_eq!(
            compute_verification_freshness(&missing_before, &[], Some("fp-current")),
            (
                "unknown".to_string(),
                vec!["fingerprint_unavailable".to_string()]
            )
        );

        let parser_summary =
            |confidence: &str, failed: i64, truncated_input: bool| ParsedTestSummary {
                framework: "cargo".to_string(),
                passed: 2,
                failed,
                ignored: 0,
                skipped: 0,
                failure_names: Vec::new(),
                confidence: confidence.to_string(),
                parser_version: PARSER_VERSION.to_string(),
                truncated_input,
            };
        let mut parser_truncated = fresh.clone();
        parser_truncated.parser = Some(parser_summary("high", 0, true));
        assert_eq!(
            compute_verification_freshness(&parser_truncated, &[], Some("fp-current")).1,
            vec!["parser_truncated_input".to_string()]
        );
        let mut parser_low = fresh.clone();
        parser_low.parser = Some(parser_summary("low", 0, false));
        assert_eq!(
            compute_verification_freshness(&parser_low, &[], Some("fp-current")).1,
            vec!["parser_low_confidence".to_string()]
        );
        let mut parser_failed = fresh.clone();
        parser_failed.parser = Some(parser_summary("high", 1, false));
        assert_eq!(
            compute_verification_freshness(&parser_failed, &[], Some("fp-current")).1,
            vec!["parser_failed_tests".to_string()]
        );
        let mut output_truncated = fresh.clone();
        output_truncated.output.stdout_truncated = true;
        assert_eq!(
            compute_verification_freshness(&output_truncated, &[], Some("fp-current")).1,
            vec!["output_truncated".to_string()]
        );

        let mut zero_tests = fresh.clone();
        zero_tests.parser = Some(ParsedTestSummary {
            framework: "cargo".to_string(),
            passed: 0,
            failed: 0,
            ignored: 0,
            skipped: 0,
            failure_names: Vec::new(),
            confidence: "high".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: false,
        });
        assert_eq!(
            compute_verification_freshness(&zero_tests, &[], Some("fp-current")),
            ("unknown".to_string(), vec!["parser_no_tests".to_string()])
        );

        let mut multi_target = fresh.clone();
        multi_target.parser = Some(ParsedTestSummary {
            framework: "cargo".to_string(),
            passed: 3,
            failed: 0,
            ignored: 1,
            skipped: 0,
            failure_names: Vec::new(),
            confidence: "high".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: false,
        });
        assert_eq!(
            compute_verification_freshness(&multi_target, &[], Some("fp-current")).0,
            "fresh"
        );
    }

    #[test]
    fn verifier_cache_artifacts_do_not_invalidate_workspace_fingerprint() {
        let directory = tempfile::tempdir().expect("temp directory");
        let root = directory.path();
        std::fs::create_dir_all(root.join("src")).expect("src dir");
        std::fs::write(root.join("src/main.rs"), "fn main() {}\n").expect("source file");
        let before =
            crate::durable_agent::compute_workspace_fingerprint(root).expect("fingerprint before");

        std::fs::create_dir_all(root.join(".pytest_cache/v/cache")).expect("pytest cache dir");
        std::fs::write(root.join(".pytest_cache/v/cache/nodeids"), "[]").expect("pytest cache");
        std::fs::create_dir_all(root.join(".ruff_cache/0")).expect("ruff cache dir");
        std::fs::write(root.join(".ruff_cache/0/data"), "[]").expect("ruff cache");
        std::fs::create_dir_all(root.join("coverage")).expect("coverage dir");
        std::fs::write(root.join("coverage/lcov.info"), "TN:\n").expect("coverage file");
        std::fs::write(root.join(".eslintcache"), "{}").expect("eslint cache");
        std::fs::write(root.join("tsconfig.tsbuildinfo"), "{}").expect("tsbuildinfo");
        let after_cache = crate::durable_agent::compute_workspace_fingerprint(root)
            .expect("fingerprint after cache writes");
        assert_eq!(before, after_cache);

        std::fs::write(
            root.join("src/main.rs"),
            "fn main() { println!(\"changed\"); }\n",
        )
        .expect("source edit");
        let after_edit =
            crate::durable_agent::compute_workspace_fingerprint(root).expect("fingerprint edit");
        assert_ne!(before, after_edit);
    }

    #[test]
    fn completion_excludes_parser_and_output_truncation_from_verified() {
        let mut truncation_cases = Vec::new();
        let mut parser_truncated = fresh_test_receipt("c-1", 150);
        parser_truncated.parser = Some(ParsedTestSummary {
            framework: "cargo".to_string(),
            passed: 2,
            failed: 0,
            ignored: 0,
            skipped: 0,
            failure_names: Vec::new(),
            confidence: "low".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: true,
        });
        truncation_cases.push(parser_truncated);
        let mut output_truncated = fresh_test_receipt("c-2", 150);
        output_truncated.output.stdout_truncated = true;
        output_truncated.output.omitted_output = true;
        truncation_cases.push(output_truncated);
        let mut parser_failed = fresh_test_receipt("c-3", 150);
        parser_failed.parser = Some(ParsedTestSummary {
            framework: "vitest".to_string(),
            passed: 2,
            failed: 1,
            ignored: 0,
            skipped: 0,
            failure_names: vec!["suite > case".to_string()],
            confidence: "high".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: false,
        });
        truncation_cases.push(parser_failed);

        for unsafe_receipt in truncation_cases {
            let refreshed = refreshed(unsafe_receipt);
            assert_eq!(refreshed.freshness, "unknown");
            let summary = build_verification_summary(std::slice::from_ref(&refreshed));
            assert_ne!(summary.status, "passed");
            assert_eq!(summary.status, "partial");
            let assessment = assess_completion(&completion_input(
                vec![],
                vec![command(
                    "c-unsafe",
                    "approved",
                    "succeeded",
                    Some(refreshed),
                )],
            ));
            assert_ne!(assessment.kind, "verification_confirmed");
            assert!(
                assessment
                    .verification_results
                    .iter()
                    .all(|result| { result.freshness != "fresh" && result.freshness != "stale" })
            );
        }
    }

    #[test]
    fn completion_rejects_zero_test_evidence_and_accepts_multi_target_cargo() {
        let mut zero_tests = fresh_test_receipt("c-zero", 150);
        zero_tests.parser = Some(ParsedTestSummary {
            framework: "cargo".to_string(),
            passed: 0,
            failed: 0,
            ignored: 0,
            skipped: 0,
            failure_names: Vec::new(),
            confidence: "high".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: false,
        });
        let zero_assessment = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-zero",
                "approved",
                "succeeded",
                Some(refreshed(zero_tests)),
            )],
        ));
        assert_ne!(zero_assessment.kind, "verification_confirmed");
        assert!(
            zero_assessment
                .stale_reasons
                .contains(&"parser_no_tests".to_string())
        );
        assert_eq!(zero_assessment.verification_results[0].freshness, "unknown");

        let mut go_receipt = fresh_test_receipt("c-go", 150);
        go_receipt.parser = parse_test_summary("?   \texample.com/pkg\t[no test files]\n", false);
        assert!(
            go_receipt.parser.is_some(),
            "no-test-file output must produce a zero-test summary"
        );
        let go_freshness = compute_verification_freshness(&go_receipt, &[], Some("fp-current"));
        assert_eq!(go_freshness.0, "unknown");
        assert!(go_freshness.1.contains(&"parser_no_tests".to_string()));
        let go_assessment = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-go",
                "approved",
                "succeeded",
                Some(refreshed(go_receipt)),
            )],
        ));
        assert_ne!(go_assessment.kind, "verification_confirmed");
        assert!(
            go_assessment
                .stale_reasons
                .contains(&"parser_no_tests".to_string())
        );

        let mut multi_target = fresh_test_receipt("c-multi", 150);
        multi_target.parser = Some(ParsedTestSummary {
            framework: "cargo".to_string(),
            passed: 3,
            failed: 0,
            ignored: 1,
            skipped: 0,
            failure_names: Vec::new(),
            confidence: "high".to_string(),
            parser_version: PARSER_VERSION.to_string(),
            truncated_input: false,
        });
        let multi_assessment = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-multi",
                "approved",
                "succeeded",
                Some(refreshed(multi_target)),
            )],
        ));
        assert_eq!(multi_assessment.kind, "verification_confirmed");
    }

    #[test]
    fn node_test_runner_summary_verifies_and_zero_node_summary_does_not() {
        let output = "\n> gemini-smoke-project@1.0.0 test\n> node --test\n\n✔ add returns the sum of two numbers (0.6437ms)\n✔ multiply returns the product of two numbers (0.1429ms)\nℹ tests 2\nℹ suites 0\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 80.6741\n";
        let parsed = parse_test_summary(output, false).expect("node summary");
        assert_eq!(parsed.framework, "node");
        assert_eq!((parsed.passed, parsed.failed, parsed.skipped), (2, 0, 0));
        assert_eq!(parsed.confidence, "high");
        let mut receipt = fresh_test_receipt("c-node", 150);
        receipt.parser = Some(parsed);
        assert_eq!(
            compute_verification_freshness(&receipt, &[], Some("fp-current")).0,
            "fresh"
        );
        let assessment = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-node",
                "approved",
                "succeeded",
                Some(refreshed(receipt)),
            )],
        ));
        assert_eq!(assessment.kind, "verification_confirmed");

        let zero = parse_test_summary(
            "ℹ tests 0\nℹ suites 0\nℹ pass 0\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n",
            false,
        )
        .expect("zero node summary");
        assert_eq!(zero.framework, "node");
        assert_eq!((zero.passed, zero.failed), (0, 0));
        let mut zero_receipt = fresh_test_receipt("c-node-zero", 150);
        zero_receipt.parser = Some(zero);
        let zero_freshness = compute_verification_freshness(&zero_receipt, &[], Some("fp-current"));
        assert_eq!(zero_freshness.0, "unknown");
        assert!(zero_freshness.1.contains(&"parser_no_tests".to_string()));
    }

    #[test]
    fn completion_results_are_bounded_to_latest_twenty() {
        let commands = (0..25)
            .map(|index| {
                command(
                    &format!("c-{index:02}"),
                    "approved",
                    "succeeded",
                    Some(refreshed(fresh_test_receipt(
                        &format!("c-{index:02}"),
                        100 + index,
                    ))),
                )
            })
            .collect();
        let assessment = assess_completion(&completion_input(vec![], commands));
        assert_eq!(assessment.kind, "verification_confirmed");
        assert_eq!(assessment.verification_results.len(), 20);
        assert_eq!(assessment.verification_results[0].command_id, "c-05");
        assert_eq!(assessment.verification_results[19].command_id, "c-24");
    }

    #[test]
    fn completion_unverified_cases() {
        let assessment = assess_completion(&completion_input(vec![], vec![]));
        assert_eq!(assessment.kind, "unverified");
        assert_eq!(assessment.reported_summary, "Model summary");
        assert_eq!(assessment.run_version, 7);
        assert_eq!(assessment.checkpoint_seq, 3);
        assert_eq!(
            assessment.workspace_fingerprint_at_assessment.as_deref(),
            Some("fp-current")
        );
        assert_eq!(assessment.fingerprint_coverage, "bounded");

        let rejected = assess_completion(&completion_input(
            vec![operation("rejected", "not_required", None)],
            vec![],
        ));
        assert_eq!(rejected.kind, "unverified");
        assert_eq!(rejected.execution_summary.rejected_operations, 1);
        assert!(rejected.blockers.is_empty());

        let rejected_command = assess_completion(&completion_input(
            vec![],
            vec![command("c-rej", "rejected", "not_required", None)],
        ));
        assert_eq!(rejected_command.kind, "unverified");
        assert_eq!(rejected_command.execution_summary.rejected_commands, 1);
        assert!(rejected_command.blockers.is_empty());

        let ordinary = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-ordinary",
                "approved",
                "succeeded",
                Some(receipt(
                    "c-ordinary",
                    "unknown",
                    "low",
                    "succeeded",
                    Some(0),
                    "observed_exit",
                    Some("fp-current"),
                    Some(80),
                    Some(90),
                )),
            )],
        ));
        assert_eq!(ordinary.kind, "unverified");
        assert_eq!(ordinary.execution_summary.succeeded_commands, 1);

        let format_only = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-format",
                "approved",
                "succeeded",
                Some(receipt(
                    "c-format",
                    "format",
                    "high",
                    "succeeded",
                    Some(0),
                    "observed_exit",
                    Some("fp-current"),
                    Some(80),
                    Some(90),
                )),
            )],
        ));
        assert_eq!(format_only.kind, "unverified");
        assert_eq!(format_only.verification_results[0].freshness, "unknown");
    }

    #[test]
    fn completion_execution_confirmed_requires_file_operation_and_allows_rejected() {
        let assessment = assess_completion(&completion_input(
            vec![
                operation("approved", "succeeded", Some(100)),
                operation("rejected", "not_required", None),
            ],
            vec![],
        ));
        assert_eq!(assessment.kind, "execution_confirmed");
        assert_eq!(assessment.execution_summary.succeeded_operations, 1);
        assert_eq!(assessment.execution_summary.rejected_operations, 1);
        assert!(assessment.blockers.is_empty());

        let format_with_op = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(100))],
            vec![command(
                "c-format",
                "approved",
                "succeeded",
                Some(receipt(
                    "c-format",
                    "format",
                    "high",
                    "succeeded",
                    Some(0),
                    "observed_exit",
                    Some("fp-current"),
                    Some(110),
                    Some(120),
                )),
            )],
        ));
        assert_eq!(format_with_op.kind, "execution_confirmed");

        let failed_only = assess_completion(&completion_input(
            vec![operation("approved", "failed", Some(100))],
            vec![],
        ));
        assert_eq!(failed_only.kind, "unverified");
        assert_eq!(failed_only.execution_summary.failed_operations, 1);
        assert!(
            failed_only
                .blockers
                .contains(&"failed_file_operations".to_string())
        );

        let failed_with_evidence = assess_completion(&completion_input(
            vec![
                operation("approved", "succeeded", Some(100)),
                operation("approved", "failed", Some(110)),
            ],
            vec![],
        ));
        assert_eq!(failed_with_evidence.kind, "partially_verified");
        assert!(
            failed_with_evidence
                .blockers
                .contains(&"failed_file_operations".to_string())
        );
    }

    #[test]
    fn completion_verification_confirmed_and_stale_conflicts() {
        let confirmed = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(50))],
            vec![command(
                "c-test",
                "approved",
                "succeeded",
                Some(fresh_test_receipt("c-test", 150)),
            )],
        ));
        assert_eq!(confirmed.kind, "verification_confirmed");
        assert_eq!(confirmed.verification_results.len(), 1);
        assert_eq!(confirmed.verification_results[0].freshness, "fresh");
        assert!(confirmed.blockers.is_empty());

        let stale = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-test",
                "approved",
                "succeeded",
                Some(receipt(
                    "c-test",
                    "test",
                    "high",
                    "succeeded",
                    Some(0),
                    "observed_exit",
                    Some("fp-old"),
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(stale.kind, "partially_verified");
        assert_eq!(stale.verification_results[0].freshness, "stale");
        assert!(stale.blockers.contains(&"stale_verification".to_string()));
        assert!(
            stale
                .stale_reasons
                .contains(&"workspace_changed_since_verification".to_string())
        );

        let failed_test = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-test",
                "approved",
                "failed",
                Some(receipt(
                    "c-test",
                    "test",
                    "high",
                    "failed",
                    Some(1),
                    "observed_exit",
                    Some("fp-current"),
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(failed_test.kind, "partially_verified");
        assert_eq!(failed_test.execution_summary.failed_commands, 1);
        assert!(
            failed_test
                .blockers
                .contains(&"failed_commands".to_string())
        );

        let cancelled = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-test",
                "approved",
                "cancelled",
                Some(receipt(
                    "c-test",
                    "test",
                    "high",
                    "cancelled",
                    None,
                    "cancelled",
                    None,
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(cancelled.kind, "partially_verified");
        assert_eq!(cancelled.execution_summary.cancelled_commands, 1);
        assert!(
            cancelled
                .blockers
                .contains(&"cancelled_commands".to_string())
        );

        let timed_out = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-test",
                "approved",
                "timed_out",
                Some(receipt(
                    "c-test",
                    "test",
                    "high",
                    "timed_out",
                    None,
                    "timed_out",
                    None,
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(timed_out.kind, "partially_verified");
        assert_eq!(timed_out.execution_summary.timed_out_commands, 1);
        assert!(
            timed_out
                .blockers
                .contains(&"timed_out_commands".to_string())
        );
    }

    #[test]
    fn completion_supersedes_failed_verification_only_after_mutation_and_later_fresh_success() {
        let initial_failed = receipt(
            "c-failed",
            "test",
            "high",
            "failed",
            Some(1),
            "observed_exit",
            Some("fp-old"),
            Some(80),
            Some(100),
        );
        let mut later_success = fresh_test_receipt("c-success", 300);
        later_success.fingerprint_after = Some("fp-current".to_string());

        let superseded = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(200))],
            vec![
                command(
                    "c-failed",
                    "approved",
                    "failed",
                    Some(initial_failed.clone()),
                ),
                command(
                    "c-success",
                    "approved",
                    "succeeded",
                    Some(later_success.clone()),
                ),
            ],
        ));
        assert_eq!(superseded.kind, "verification_confirmed");
        assert_eq!(superseded.verification_results.len(), 2);
        assert_eq!(superseded.verification_results[0].command_id, "c-failed");
        assert!(superseded.blockers.is_empty());

        let no_mutation = assess_completion(&completion_input(
            vec![],
            vec![
                command(
                    "c-failed",
                    "approved",
                    "failed",
                    Some(initial_failed.clone()),
                ),
                command(
                    "c-success",
                    "approved",
                    "succeeded",
                    Some(later_success.clone()),
                ),
            ],
        ));
        assert_eq!(no_mutation.kind, "partially_verified");
        assert!(
            no_mutation
                .blockers
                .contains(&"failed_commands".to_string())
        );

        let mutation_no_later_test = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(200))],
            vec![command(
                "c-failed",
                "approved",
                "failed",
                Some(initial_failed),
            )],
        ));
        assert_eq!(mutation_no_later_test.kind, "partially_verified");

        let mut stale_later = fresh_test_receipt("c-late-stale", 400);
        stale_later.fingerprint_after = Some("fp-old".to_string());
        let late_stale = assess_completion(&completion_input(
            vec![],
            vec![
                command("c-success", "approved", "succeeded", Some(later_success)),
                command("c-late-stale", "approved", "succeeded", Some(stale_later)),
            ],
        ));
        assert_eq!(late_stale.kind, "partially_verified");
        assert!(
            late_stale
                .blockers
                .contains(&"stale_verification".to_string())
        );
        assert!(
            late_stale
                .blockers
                .contains(&"later_failed_or_stale_verification".to_string())
        );
    }

    #[test]
    fn completion_attested_evidence_never_confirms_verification() {
        let attested_receipt = receipt(
            "c-unknown",
            "test",
            "high",
            "unknown",
            None,
            "user_attested",
            None,
            Some(80),
            Some(100),
        );
        let mut attested_command = command(
            "c-unknown",
            "approved",
            "unknown",
            Some(attested_receipt.clone()),
        );
        attested_command.verification_state = "verified".to_string();
        attested_command.verification_outcome = Some("completed".to_string());

        let alone = assess_completion(&completion_input(vec![], vec![attested_command.clone()]));
        assert_eq!(alone.kind, "unverified");
        assert_eq!(alone.execution_summary.attested_commands, 1);
        assert!(
            alone
                .blockers
                .contains(&"user_attested_evidence".to_string())
        );
        assert_eq!(alone.verification_results[0].freshness, "unknown");
        assert!(
            alone.verification_results[0]
                .stale_reasons
                .contains(&"user_attested".to_string())
        );

        let with_observed = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(50))],
            vec![attested_command.clone()],
        ));
        assert_eq!(with_observed.kind, "partially_verified");
        assert!(
            with_observed
                .blockers
                .contains(&"user_attested_evidence".to_string())
        );

        let plus_fresh_success = assess_completion(&completion_input(
            vec![],
            vec![
                attested_command,
                command(
                    "c-fresh",
                    "approved",
                    "succeeded",
                    Some(fresh_test_receipt("c-fresh", 150)),
                ),
            ],
        ));
        assert_eq!(plus_fresh_success.kind, "partially_verified");
        assert!(!plus_fresh_success.blockers.is_empty());
    }

    #[test]
    fn completion_records_pending_unknown_and_rejected_blockers() {
        let pending = assess_completion(&completion_input(
            vec![operation("pending", "not_started", None)],
            vec![command(
                "c-fresh",
                "approved",
                "succeeded",
                Some(fresh_test_receipt("c-fresh", 150)),
            )],
        ));
        assert_eq!(pending.kind, "partially_verified");
        assert!(
            pending
                .blockers
                .contains(&"pending_file_operations".to_string())
        );

        let unknown_only = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-unknown",
                "approved",
                "unknown",
                Some(receipt(
                    "c-unknown",
                    "test",
                    "high",
                    "unknown",
                    None,
                    "unknown",
                    None,
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(unknown_only.kind, "unverified");
        assert_eq!(unknown_only.execution_summary.unknown_commands, 1);
        assert!(
            unknown_only
                .blockers
                .contains(&"unknown_commands".to_string())
        );

        let unknown_with_observed = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(50))],
            vec![command(
                "c-unknown",
                "approved",
                "unknown",
                Some(receipt(
                    "c-unknown",
                    "test",
                    "high",
                    "unknown",
                    None,
                    "unknown",
                    None,
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(unknown_with_observed.kind, "partially_verified");
        assert!(
            unknown_with_observed
                .blockers
                .contains(&"unknown_commands".to_string())
        );

        let failed_non_verification = assess_completion(&completion_input(
            vec![],
            vec![command(
                "c-script",
                "approved",
                "failed",
                Some(receipt(
                    "c-script",
                    "unknown",
                    "low",
                    "failed",
                    Some(2),
                    "observed_exit",
                    Some("fp-current"),
                    Some(80),
                    Some(100),
                )),
            )],
        ));
        assert_eq!(failed_non_verification.kind, "partially_verified");
        assert!(
            failed_non_verification
                .blockers
                .contains(&"failed_commands".to_string())
        );

        let canceled_pending = assess_completion(&completion_input(
            vec![operation("approved", "succeeded", Some(100))],
            vec![command(
                "c-user-cancelled",
                "cancelled",
                "not_required",
                None,
            )],
        ));
        assert_eq!(canceled_pending.kind, "execution_confirmed");
        assert_eq!(canceled_pending.execution_summary.cancelled_commands, 1);
    }

    #[test]
    fn verification_summary_statuses_and_receipt_cap() {
        let refreshed = |mut receipt: VerificationReceipt| {
            refresh_receipt_freshness(&mut receipt, &[], Some("fp-current"));
            receipt
        };
        let none = build_verification_summary(&[]);
        assert_eq!(none.status, "none");
        assert!(none.current_receipt.is_none());

        let passed = build_verification_summary(&[refreshed(fresh_test_receipt("c-pass", 150))]);
        assert_eq!(passed.status, "passed");
        assert_eq!(
            passed.current_receipt.expect("current").identity.command_id,
            "c-pass"
        );

        let failed = build_verification_summary(&[refreshed(receipt(
            "c-fail",
            "test",
            "high",
            "failed",
            Some(1),
            "observed_exit",
            Some("fp-current"),
            Some(80),
            Some(100),
        ))]);
        assert_eq!(failed.status, "failed");

        let stale = build_verification_summary(&[refreshed(receipt(
            "c-stale",
            "test",
            "high",
            "succeeded",
            Some(0),
            "observed_exit",
            Some("fp-old"),
            Some(80),
            Some(100),
        ))]);
        assert_eq!(stale.status, "stale");

        let mut attested = receipt(
            "c-unknown",
            "test",
            "high",
            "unknown",
            None,
            "user_attested",
            None,
            Some(80),
            Some(100),
        );
        attested.stale_reasons = vec!["user_attested".to_string()];
        let partial = build_verification_summary(&[attested]);
        assert_eq!(partial.status, "unverified");

        let mut many = Vec::new();
        for index in 0..25 {
            many.push(refreshed(fresh_test_receipt(
                &format!("c-{index:02}"),
                100 + index,
            )));
        }
        let bounded = build_verification_summary(&many);
        assert_eq!(bounded.receipts.len(), 20);
        assert_eq!(bounded.receipts[0].identity.command_id, "c-05");
        assert_eq!(bounded.receipts[19].identity.command_id, "c-24");
    }
}
