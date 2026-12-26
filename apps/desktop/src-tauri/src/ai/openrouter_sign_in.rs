//! Signing in to OpenRouter in the browser (OAuth with PKCE). The key it gives goes from here to the
//! vault of the operating system and is never shown to the interface.

use super::Cancellation;
use super::errors::{http_error, network_error};
use super::transport::{read_error_text, read_limited_text};
use super::types::ProviderId;
use crate::error::{CommandError, CommandResult};
use crate::interface_language::current_language;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use secrecy::SecretString;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use url::Url;

/// The code from the browser is good for ten minutes, and people may first have to sign up.
pub(crate) const SIGN_IN_TIME: Duration = Duration::from_secs(10 * 60);
const SIGN_IN_PAGE: &str = "https://openrouter.ai/auth";
const CALLBACK_PATH: &str = "/callback";
const MAX_REQUEST_BYTES: usize = 16 * 1024;
const REQUEST_TIME: Duration = Duration::from_secs(10);

/// 244 random bits from the operating system, as letters and digits.
fn random_text() -> String {
    format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    )
}

fn failed(code: &str, message: &str) -> CommandError {
    CommandError::new(code, message)
}

/// Opens the browser through `open`, waits for the person to agree there, and returns the new key.
pub(crate) async fn sign_in(
    http: &reqwest::Client,
    base_url: &str,
    cancellation: &Cancellation,
    time: Duration,
    open: impl FnOnce(&Url) -> CommandResult<()>,
) -> CommandResult<SecretString> {
    let unavailable = |_| {
        failed(
            "sign_in_failed",
            "Could not wait for the answer of the browser.",
        )
    };
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(unavailable)?;
    let port = listener.local_addr().map_err(unavailable)?.port();

    let verifier = random_text();
    let state = random_text();
    let mut page = Url::parse(SIGN_IN_PAGE).expect("the address of the sign-in page is valid");
    page.query_pairs_mut()
        .append_pair(
            "callback_url",
            &format!("http://localhost:{port}{CALLBACK_PATH}"),
        )
        .append_pair(
            "code_challenge",
            &URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes())),
        )
        .append_pair("code_challenge_method", "S256")
        .append_pair("key_label", "Kloster AI Studio")
        .append_pair("state", &state);
    open(&page)?;

    let work = async {
        let code = tokio::time::timeout(time, wait_for_code(listener, &state))
            .await
            .map_err(|_| failed("sign_in_timeout", "Nobody signed in within ten minutes."))??;
        exchange(http, base_url, &code, &verifier).await
    };

    tokio::select! {
        biased;
        _ = cancellation.notified() => Err(failed("sign_in_cancelled", "Signing in was cancelled.")),
        result = work => result,
    }
}

/// Browsers open spare connections and ask for an icon, so every connection is served on its own
/// until one brings the code.
async fn wait_for_code(listener: TcpListener, state: &str) -> CommandResult<String> {
    let (sender, mut codes) = mpsc::channel(1);

    loop {
        tokio::select! {
            Some(code) = codes.recv() => return Ok(code),
            connection = listener.accept() => {
                let Ok((stream, _)) = connection else {
                    return Err(failed("sign_in_failed", "Could not wait for the answer of the browser."));
                };
                let (sender, state) = (sender.clone(), state.to_string());
                tokio::spawn(async move {
                    if let Ok(Some(code)) =
                        tokio::time::timeout(REQUEST_TIME, answer_browser(stream, &state)).await
                    {
                        let _ = sender.send(code).await;
                    }
                });
            }
        }
    }
}

async fn answer_browser(mut stream: TcpStream, state: &str) -> Option<String> {
    let mut request = Vec::new();
    let mut buffer = [0_u8; 2048];

    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
        let read = stream.read(&mut buffer).await.ok()?;
        if read == 0 || request.len() + read > MAX_REQUEST_BYTES {
            return None;
        }
        request.extend_from_slice(&buffer[..read]);
    }

    let code = code_from_request(&String::from_utf8_lossy(&request), state);
    let (status, text) = if code.is_some() {
        ("200 OK", current_language().dialog_texts().signed_in_page)
    } else {
        ("404 Not Found", "")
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

    code
}

/// The code, if the request is the answer to our own question and not from another page.
fn code_from_request(request: &str, state: &str) -> Option<String> {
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
    };

    if url.path() != CALLBACK_PATH || value("state").as_deref() != Some(state) {
        return None;
    }

    value("code").filter(|code| !code.is_empty())
}

async fn exchange(
    http: &reqwest::Client,
    base_url: &str,
    code: &str,
    verifier: &str,
) -> CommandResult<SecretString> {
    let provider = ProviderId::Openrouter;
    let response = http
        .post(format!("{base_url}/auth/keys"))
        .timeout(Duration::from_secs(60))
        .json(&json!({
            "code": code,
            "code_verifier": verifier,
            "code_challenge_method": "S256",
        }))
        .send()
        .await
        .map_err(|_| network_error(provider))?;
    let status = response.status();

    if !status.is_success() {
        let body = read_error_text(response).await;
        return Err(http_error(provider, status, &body, None));
    }

    let body = read_limited_text(response, provider).await?;
    serde_json::from_str::<Value>(&body)
        .ok()
        .and_then(|value| value.get("key")?.as_str().map(str::to_string))
        .filter(|key| !key.trim().is_empty())
        .map(SecretString::from)
        .ok_or_else(|| failed("sign_in_failed", "OpenRouter did not return a key."))
}

/// Opens the sign-in page in the browser of the person. Only this one site is ever opened.
pub(crate) fn open_in_browser(page: &Url) -> CommandResult<()> {
    let ours = page.scheme() == "https" && page.host_str() == Some("openrouter.ai");

    if ours && open_page(page.as_str()) {
        Ok(())
    } else {
        Err(failed(
            "browser_not_opened",
            "Could not open the browser. Paste a key instead.",
        ))
    }
}

#[cfg(windows)]
pub(crate) fn open_page(address: &str) -> bool {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<_>>();
    let (verb, address) = (wide("open"), wide(address));

    // SAFETY: both texts end with a zero and outlive the call; the other pointers may be null.
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            address.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    // Values above 32 mean success.
    result as isize > 32
}

#[cfg(not(windows))]
pub(crate) fn open_page(address: &str) -> bool {
    let program = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };

    match std::process::Command::new(program).arg(address).spawn() {
        Ok(mut child) => {
            std::thread::spawn(move || child.wait());
            true
        }
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use secrecy::ExposeSecret;
    use std::sync::{Arc, Mutex};

    fn query(url: &Url, name: &str) -> String {
        url.query_pairs()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
            .expect("query value")
    }

    fn client() -> reqwest::Client {
        reqwest::Client::builder()
            .no_proxy()
            .build()
            .expect("client")
    }

    /// Stands in for `POST /auth/keys` and hands over what it was sent.
    async fn key_server() -> (String, tokio::task::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let address = format!("http://{}", listener.local_addr().expect("address"));
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.expect("accept");
            let mut bytes = Vec::new();
            let mut buffer = [0_u8; 4096];
            while !bytes.ends_with(b"}") {
                let read = stream.read(&mut buffer).await.expect("read");
                assert!(read > 0);
                bytes.extend_from_slice(&buffer[..read]);
            }
            let body = r#"{"key":"made-by-the-test-server"}"#;
            let reply = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(reply.as_bytes()).await.expect("write");
            String::from_utf8(bytes).expect("text")
        });
        (address, server)
    }

    #[tokio::test]
    async fn the_browser_brings_a_code_that_becomes_a_key() {
        let (base_url, server) = key_server().await;
        let opened = Arc::new(Mutex::new(None));
        let page = Arc::clone(&opened);

        let key = sign_in(
            &client(),
            &base_url,
            &Cancellation::new(),
            Duration::from_secs(10),
            move |url| {
                *page.lock().expect("lock") = Some(url.clone());
                let callback = query(url, "callback_url").replace("localhost", "127.0.0.1");
                let state = query(url, "state");
                tokio::spawn(async move {
                    // A spare connection, a page that guesses, and then the real answer.
                    let address = callback.replace("http://", "").replace("/callback", "");
                    let _spare = TcpStream::connect(address).await.expect("connect");
                    let ask = |query: String| {
                        let url = format!("{callback}?{query}");
                        async move { client().get(url).send().await.expect("answer").status() }
                    };
                    assert_eq!(ask("code=forged&state=guess".to_string()).await, 404);
                    assert_eq!(ask(format!("code=real&state={state}")).await, 200);
                });
                Ok(())
            },
        )
        .await
        .expect("key");

        assert_eq!(key.expose_secret(), "made-by-the-test-server");

        let request = server.await.expect("server");
        assert!(request.starts_with("POST /auth/keys "));
        let body: Value =
            serde_json::from_str(request.split("\r\n\r\n").nth(1).expect("body")).expect("json");
        assert_eq!(body["code"], "real");
        let page = opened.lock().expect("lock").take().expect("opened page");
        let verifier = body["code_verifier"].as_str().expect("verifier");
        assert_eq!(
            query(&page, "code_challenge"),
            URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
        );
        assert!(!page.as_str().contains(verifier));
        assert_eq!(page.host_str(), Some("openrouter.ai"));
    }

    #[tokio::test]
    async fn waiting_ends_when_cancelled_or_too_long() {
        let cancellation = Cancellation::new();
        cancellation.cancel();
        let wait = |cancellation, time| async move {
            sign_in(&client(), "http://127.0.0.1:1", &cancellation, time, |_| {
                Ok(())
            })
            .await
            .expect_err("no key")
            .code
        };
        assert_eq!(wait(cancellation, SIGN_IN_TIME).await, "sign_in_cancelled");
        assert_eq!(
            wait(Cancellation::new(), Duration::from_millis(20)).await,
            "sign_in_timeout"
        );
    }

    #[test]
    fn opens_no_other_site() {
        let other = Url::parse("https://example.com/auth").expect("url");
        assert_eq!(
            open_in_browser(&other).expect_err("other site").code,
            "browser_not_opened"
        );
    }
}
