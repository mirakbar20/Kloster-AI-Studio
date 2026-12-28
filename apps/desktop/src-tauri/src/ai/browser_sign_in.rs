//! Signing in in the browser of the person (RFC 8252). The app waits on its own address of this
//! computer for one code. The code is worth nothing without the secret that stays in the app (PKCE).

use super::Cancellation;
use crate::error::{CommandError, CommandResult};
use crate::interface_language::current_language;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};
use std::future::Future;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use url::Url;

/// The code from the browser is good for ten minutes, and people may first have to sign up.
pub(crate) const SIGN_IN_TIME: Duration = Duration::from_secs(10 * 60);
pub(crate) const CALLBACK_PATH: &str = "/callback";
const MAX_REQUEST_BYTES: usize = 16 * 1024;
const REQUEST_TIME: Duration = Duration::from_secs(10);

/// What the browser brought: a code, or a word about why there is none.
pub(crate) type Answer = Result<String, String>;

pub(crate) struct BrowserSignIn {
    listener: TcpListener,
    pub(crate) port: u16,
    pub(crate) state: String,
    pub(crate) verifier: String,
}

/// 244 random bits from the operating system, as letters and digits.
fn random_text() -> String {
    format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    )
}

fn no_waiting() -> CommandError {
    CommandError::new(
        "sign_in_failed",
        "Could not wait for the answer of the browser.",
    )
}

impl BrowserSignIn {
    pub(crate) async fn start() -> CommandResult<Self> {
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .await
            .map_err(|_| no_waiting())?;
        let port = listener.local_addr().map_err(|_| no_waiting())?.port();

        Ok(Self {
            listener,
            port,
            state: random_text(),
            verifier: random_text(),
        })
    }

    pub(crate) fn challenge(&self) -> String {
        URL_SAFE_NO_PAD.encode(Sha256::digest(self.verifier.as_bytes()))
    }

    /// Browsers open spare connections and ask for an icon, so every connection is served on its own
    /// until one brings the answer.
    pub(crate) async fn answer(&self, time: Duration) -> CommandResult<Answer> {
        let (sender, mut answers) = mpsc::channel(1);
        let wait = async {
            loop {
                tokio::select! {
                    Some(answer) = answers.recv() => return Ok(answer),
                    connection = self.listener.accept() => {
                        let (stream, _) = connection.map_err(|_| no_waiting())?;
                        let (sender, state) = (sender.clone(), self.state.clone());
                        tokio::spawn(async move {
                            if let Ok(Some(answer)) =
                                tokio::time::timeout(REQUEST_TIME, answer_browser(stream, &state)).await
                            {
                                let _ = sender.send(answer).await;
                            }
                        });
                    }
                }
            }
        };

        tokio::time::timeout(time, wait).await.map_err(|_| {
            CommandError::new("sign_in_timeout", "Nobody signed in within ten minutes.")
        })?
    }
}

/// Runs the work until the person cancels it.
pub(crate) async fn unless_cancelled<T>(
    cancellation: &Cancellation,
    work: impl Future<Output = CommandResult<T>>,
) -> CommandResult<T> {
    tokio::select! {
        biased;
        _ = cancellation.notified() => Err(cancelled()),
        result = work => result,
    }
}

pub(crate) fn cancelled() -> CommandError {
    CommandError::new("sign_in_cancelled", "Signing in was cancelled.")
}

async fn answer_browser(mut stream: TcpStream, state: &str) -> Option<Answer> {
    let mut request = Vec::new();
    let mut buffer = [0_u8; 2048];

    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
        let read = stream.read(&mut buffer).await.ok()?;
        if read == 0 || request.len() + read > MAX_REQUEST_BYTES {
            return None;
        }
        request.extend_from_slice(&buffer[..read]);
    }

    let answer = answer_in(&String::from_utf8_lossy(&request), state);
    let texts = current_language().dialog_texts();
    let (status, text) = match &answer {
        Some(Ok(_)) => ("200 OK", texts.signed_in_page),
        Some(Err(_)) => ("200 OK", texts.not_signed_in_page),
        None => ("404 Not Found", ""),
    };
    let body = format!(
        "<!doctype html><meta charset=\"utf-8\"><title>Kloster AI Studio</title>\
         <body style=\"font:18px system-ui;margin:20vh auto;max-width:30rem;padding:0 1.5rem\">\
         <p>{text}</p>"
    );
    let reply = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
         Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(reply.as_bytes()).await;
    let _ = stream.shutdown().await;

    answer
}

/// The answer, if the request belongs to our own question and does not come from another page.
fn answer_in(request: &str, state: &str) -> Option<Answer> {
    let mut words = request.lines().next()?.split_whitespace();
    if words.next() != Some("GET") {
        return None;
    }

    let url = Url::parse("http://localhost")
        .ok()?
        .join(words.next()?)
        .ok()?;
    let value = |name: &str| {
        url.query_pairs()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
            .filter(|value| !value.is_empty())
    };

    if url.path() != CALLBACK_PATH || value("state").as_deref() != Some(state) {
        return None;
    }

    match value("error") {
        Some(error) => Some(Err(error)),
        None => value("code").map(Ok),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_answer_to_our_own_question_counts() {
        let answer = |line: &str| answer_in(&format!("{line} HTTP/1.1\r\n\r\n"), "ours");
        assert_eq!(
            answer("GET /callback?code=1&state=ours"),
            Some(Ok("1".to_string()))
        );
        assert_eq!(
            answer("GET /callback?error=unverified&state=ours"),
            Some(Err("unverified".to_string()))
        );
        assert_eq!(answer("GET /callback?error=x&state=theirs"), None);
        assert_eq!(answer("GET /callback?code=1"), None);
        assert_eq!(answer("GET /callback?code=&state=ours"), None);
        assert_eq!(answer("GET /favicon.ico"), None);
        assert_eq!(answer("POST /callback?code=1&state=ours"), None);
    }
}
