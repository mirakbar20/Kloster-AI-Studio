use crate::error::{CommandError, CommandResult};

const MAX_SSE_BUFFER: usize = 4 * 1024 * 1024;

#[derive(Debug, Default)]
pub(crate) struct SseDecoder {
    buffer: Vec<u8>,
    data_lines: Vec<String>,
}

impl SseDecoder {
    pub fn push(&mut self, bytes: &[u8]) -> CommandResult<Vec<String>> {
        if self.buffer.len() + bytes.len() > MAX_SSE_BUFFER {
            return Err(CommandError::new(
                "provider_stream_error",
                "The provider stream exceeded the buffer limit.",
            ));
        }

        self.buffer.extend_from_slice(bytes);
        let mut events = Vec::new();

        while let Some(position) = self.buffer.iter().position(|byte| *byte == b'\n') {
            let line_bytes = self.buffer.drain(..=position).collect::<Vec<_>>();
            let line_bytes = &line_bytes[..line_bytes.len() - 1];
            let line_bytes = line_bytes.strip_suffix(b"\r").unwrap_or(line_bytes);
            let line = String::from_utf8_lossy(line_bytes).into_owned();

            if line.is_empty() {
                if !self.data_lines.is_empty() {
                    events.push(std::mem::take(&mut self.data_lines).join("\n"));
                }
                continue;
            }

            if let Some(data) = line.strip_prefix("data:") {
                let data = data.strip_prefix(' ').unwrap_or(data);
                self.data_lines.push(data.to_string());
            }
        }

        Ok(events)
    }

    pub fn finish(&mut self) -> Option<String> {
        if !self.buffer.is_empty() {
            let remaining = String::from_utf8_lossy(&self.buffer)
                .trim_end_matches('\r')
                .to_string();
            self.buffer.clear();

            if let Some(data) = remaining.strip_prefix("data:") {
                let data = data.strip_prefix(' ').unwrap_or(data);
                self.data_lines.push(data.to_string());
            }
        }

        if self.data_lines.is_empty() {
            None
        } else {
            Some(std::mem::take(&mut self.data_lines).join("\n"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_events_across_chunk_and_crlf_boundaries() {
        let mut decoder = SseDecoder::default();

        assert!(
            decoder
                .push(b"data: {\"a\":1}\r\n\r")
                .expect("partial")
                .is_empty()
        );

        let events = decoder.push(b"\ndata: [DONE]\n\n").expect("complete");
        assert_eq!(events, vec!["{\"a\":1}", "[DONE]"]);
    }

    #[test]
    fn joins_multiline_data_and_ignores_comments() {
        let mut decoder = SseDecoder::default();
        let events = decoder
            .push(b": keepalive\ndata: line one\ndata: line two\n\n")
            .expect("events");

        assert_eq!(events, vec!["line one\nline two"]);
    }

    #[test]
    fn flushes_trailing_data_on_finish() {
        let mut decoder = SseDecoder::default();
        decoder.push(b"data: final").expect("partial");
        assert_eq!(decoder.finish().as_deref(), Some("final"));
        assert_eq!(decoder.finish(), None);
    }
}
