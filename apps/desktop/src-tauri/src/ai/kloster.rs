//! The server that gives models without a key of one's own (`apps/server`, ADR-0024). Signing in gives
//! a token, which lives in the OS vault like a key and never reaches React.

use super::Cancellation;
use super::browser_sign_in::{BrowserSignIn, cancelled, unless_cancelled};
use super::config::{ensure_key_transport, normalize_base_url};
use super::errors::{http_error, network_error};
use super::transport::{read_error_text, read_limited_text};
use super::types::ProviderId;
use crate::error::{CommandError, CommandResult};
use crate::links::open_page;
use reqwest::{Client, RequestBuilder, StatusCode};
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::OnceLock;
use std::time::Duration;
use url::Url;

const TIMEOUT: Duration = Duration::from_secs(30);
/// The server keeps at most 300,000 bytes, and base64 makes them a third longer.
const MAX_PICTURE_LENGTH: usize = 420_000;
const PAGE_FAILED: &str = "kloster_payment_failed";
/// The shop that takes the money. Nothing else is ever opened from an answer of the server.
const PAYMENT_SITE: &str = "dodopayments.com";

/// What this build was made with. A build for development also takes it from the environment when it
/// starts.
fn setting(name: &str, built: Option<&str>) -> Option<String> {
    let running = if cfg!(debug_assertions) {
        std::env::var(name).ok()
    } else {
        None
    };
    running.or_else(|| built.map(str::to_string))
}

/// Whether this build offers the models of the server. Without them it has only the account
/// (ADR-0032).
pub fn has_models() -> bool {
    static MODELS: OnceLock<bool> = OnceLock::new();
    *MODELS.get_or_init(|| {
        setting("KLOSTER_MODELS", option_env!("KLOSTER_MODELS")).as_deref() == Some("1")
    })
}

/// The address of the server. Without one the app has no Kloster account.
pub fn base_url() -> Option<&'static str> {
    static ADDRESS: OnceLock<Option<String>> = OnceLock::new();

    ADDRESS
        .get_or_init(|| {
            setting("KLOSTER_SERVER", option_env!("KLOSTER_SERVER"))
                .and_then(|address| api_address(&address))
        })
        .as_deref()
}

fn api_address(server: &str) -> Option<String> {
    let server = normalize_base_url(server).ok()?;
    ensure_key_transport(&server, true).ok()?;
    Some(format!("{server}/v1"))
}

pub fn required_base_url() -> CommandResult<&'static str> {
    base_url().ok_or_else(|| {
        CommandError::new(
            "provider_not_configured",
            "This version of the app has no Kloster account.",
        )
    })
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Credits {
    /// Micro-dollars that only the cheap models can use.
    pub free: u64,
    pub paid: u64,
    /// The part of `paid` that came from bought packs.
    #[serde(default)]
    pub pack: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all(serialize = "camelCase"))]
pub struct Account {
    pub email: String,
    pub plan: String,
    pub plan_until: Option<String>,
    pub credits: Credits,
    /// Whether the server sells plans and credits.
    #[serde(default)]
    pub payments: bool,
    #[serde(default)]
    pub subscription: Option<Subscription>,
    #[serde(default)]
    pub month: Vec<Spent>,
}

/// Who the person is, as Google or GitHub said or as they wrote on the website.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Profile {
    #[serde(default)]
    pub name: String,
    /// A `data:` address, so that the window loads nothing from the network.
    #[serde(default)]
    pub picture: Option<String>,
}

/// Lets through only a small picture of a kind that cannot carry a script, as an SVG can.
fn safe_picture(picture: &str) -> bool {
    picture.len() <= MAX_PICTURE_LENGTH
        && picture
            .strip_prefix("data:image/")
            .and_then(|rest| rest.split_once(";base64,"))
            .is_some_and(|(kind, content)| {
                matches!(kind, "png" | "jpeg" | "gif" | "webp")
                    && !content.is_empty()
                    && content
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || b"+/=".contains(&byte))
            })
}

/// What one model cost this month, in micro-dollars.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Spent {
    pub model: String,
    pub requests: u64,
    pub cost: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all(serialize = "camelCase"))]
pub struct Subscription {
    pub plan: String,
    pub status: String,
    pub ends: bool,
    pub next_payment: Option<String>,
}

/// Companies that can say who a person is, instead of a code from an email.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Way {
    Google,
    Github,
}

impl Way {
    fn name(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Github => "github",
        }
    }
}

/// How a person can sign in: with companies, and with a code from an email.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Ways {
    pub ways: Vec<Way>,
    pub email: bool,
}

/// What can be bought. Prices and the credits of plans are in micro-dollars.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Offers {
    pub plans: Vec<Plan>,
    pub pack: Pack,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Plan {
    pub id: String,
    pub name: String,
    pub price: u64,
    pub credits: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pack {
    pub price: u64,
    pub credits: u64,
}

/// The server names every refusal. Unknown names fall back to the status of the answer.
pub fn refusal(body: &str) -> Option<CommandError> {
    let value: Value = serde_json::from_str(body).ok()?;
    let (code, message) = match value.pointer("/error/name")?.as_str()? {
        "email_invalid" => (
            "kloster_email_invalid",
            "This does not look like an email address.",
        ),
        "code_wrong" => ("kloster_code_wrong", "The code is wrong or too old."),
        "too_many_codes" => ("kloster_too_many_codes", "Too many codes were asked for."),
        "mail_failed" => ("kloster_mail_failed", "The code could not be sent."),
        "signed_out" => ("kloster_signed_out", "Sign in to Kloster again."),
        "account_blocked" => ("kloster_blocked", "This Kloster account is blocked."),
        "paused" => ("kloster_paused", "Kloster models are paused for now."),
        "month_limit" => (
            "kloster_month_limit",
            "Kloster models have reached the limit of this month.",
        ),
        "own_limit" => (
            "kloster_own_limit",
            "The limit that you set for this month is reached.",
        ),
        "free_limit" => (
            "kloster_free_limit",
            "The free credits for everyone are used up this month.",
        ),
        "plan_needed" => ("kloster_plan_needed", "This model needs paid credits."),
        "credits_used_up" => (
            "kloster_credits_used_up",
            "There are not enough credits for this request.",
        ),
        "credits_held" => (
            "kloster_credits_held",
            "Another request is still using the credits.",
        ),
        "plan_active" => ("kloster_plan_active", "There is a plan already."),
        "plan_running" => (
            "kloster_plan_running",
            "End the plan before deleting the account.",
        ),
        "nothing_paid" => ("kloster_nothing_paid", "There are no payments yet."),
        "payments_off" => ("kloster_payments_off", "Paying is not possible yet."),
        "payment_failed" => (PAGE_FAILED, "The payment page could not be opened."),
        "too_many_requests" | "model_busy" => (
            "provider_rate_limited",
            "The provider rate limit was reached. Try again shortly.",
        ),
        "model_unknown" => (
            "provider_endpoint_error",
            "Kloster does not have this model any more.",
        ),
        "model_failed" | "service_unavailable" => (
            "provider_unavailable",
            "Kloster models are temporarily unavailable.",
        ),
        _ => return None,
    };

    Some(CommandError::new(code, message))
}

async fn answer(request: RequestBuilder, key: Option<&SecretString>) -> CommandResult<String> {
    let provider = ProviderId::Kloster;
    let request = match key {
        Some(key) => request.bearer_auth(key.expose_secret()),
        None => request,
    };
    let response = request
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|_| network_error(provider))?;
    let status = response.status();

    if !status.is_success() {
        let body = read_error_text(response).await;
        return Err(http_error(provider, status, &body, key));
    }

    if status == StatusCode::NO_CONTENT {
        return Ok(String::new());
    }

    read_limited_text(response, provider).await
}

fn unexpected() -> CommandError {
    CommandError::new(
        "provider_error",
        "The Kloster server sent an answer that the app does not understand.",
    )
}

pub async fn send_code(
    http: &Client,
    base_url: &str,
    email: &str,
    language: &str,
) -> CommandResult<()> {
    let body = json!({ "email": email, "language": language });
    answer(
        http.post(format!("{base_url}/sign-in/code")).json(&body),
        None,
    )
    .await
    .map(|_| ())
}

fn token_in(text: &str) -> CommandResult<SecretString> {
    #[derive(Deserialize)]
    struct SignedIn {
        token: String,
    }

    serde_json::from_str::<SignedIn>(text)
        .ok()
        .filter(|signed_in| !signed_in.token.trim().is_empty())
        .map(|signed_in| SecretString::from(signed_in.token))
        .ok_or_else(unexpected)
}

pub async fn sign_in(
    http: &Client,
    base_url: &str,
    email: &str,
    code: &str,
) -> CommandResult<SecretString> {
    // The account page of the website lists the signed-in devices, and this tells them apart.
    let body = json!({ "email": email, "code": code, "system": std::env::consts::OS });
    let text = answer(http.post(format!("{base_url}/sign-in")).json(&body), None).await?;
    token_in(&text)
}

/// The ways that the server offers. A name that this version does not know is left out.
pub async fn ways(http: &Client, base_url: &str) -> CommandResult<Ways> {
    #[derive(Deserialize)]
    struct Offered {
        ways: Vec<Value>,
        email: bool,
    }

    let text = answer(http.get(format!("{base_url}/sign-in/ways")), None).await?;
    let Offered { ways, email } = serde_json::from_str(&text).map_err(|_| unexpected())?;
    Ok(Ways {
        ways: ways
            .into_iter()
            .filter_map(|way| serde_json::from_value(way).ok())
            .collect(),
        email,
    })
}

fn sign_in_failed() -> CommandError {
    CommandError::new("kloster_sign_in_failed", "Signing in did not work.")
}

/// Opens a page of our own server, which goes on to Google or GitHub. The browser brings back a code
/// that only this app can change into a token.
pub async fn sign_in_in_browser(
    http: &Client,
    base_url: &str,
    (way, language): (Way, &str),
    cancellation: &Cancellation,
    time: Duration,
    open: impl FnOnce(&Url) -> CommandResult<()>,
) -> CommandResult<SecretString> {
    let browser = BrowserSignIn::start().await?;
    let mut page = Url::parse(&format!("{base_url}/sign-in/with/{}", way.name()))
        .map_err(|_| sign_in_failed())?;
    page.query_pairs_mut()
        .append_pair("language", language)
        .append_pair("port", &browser.port.to_string())
        .append_pair("state", &browser.state)
        .append_pair("challenge", &browser.challenge());
    open(&page)?;

    unless_cancelled(cancellation, async {
        let code = browser
            .answer(time)
            .await?
            .map_err(|problem| match problem.as_str() {
                "cancelled" => cancelled(),
                "unverified" => CommandError::new(
                    "kloster_email_unverified",
                    "The email is not confirmed at the company that signs in.",
                ),
                _ => sign_in_failed(),
            })?;
        let body = json!({
            "code": code,
            "verifier": browser.verifier,
            "system": std::env::consts::OS,
        });
        let text = answer(
            http.post(format!("{base_url}/sign-in/app")).json(&body),
            None,
        )
        .await
        .map_err(|error| match error.code.as_str() {
            // This name is about a code from an email, and here nobody typed one.
            "kloster_code_wrong" => sign_in_failed(),
            _ => error,
        })?;
        token_in(&text)
    })
    .await
}

pub fn open_sign_in_page(page: &Url) -> CommandResult<()> {
    if open_page(page.as_str()) {
        Ok(())
    } else {
        Err(CommandError::new(
            "kloster_browser_not_opened",
            "Could not open the browser.",
        ))
    }
}

pub async fn sign_out(http: &Client, base_url: &str, key: &SecretString) -> CommandResult<()> {
    answer(http.post(format!("{base_url}/sign-out")), Some(key))
        .await
        .map(|_| ())
}

pub async fn account(http: &Client, base_url: &str, key: &SecretString) -> CommandResult<Account> {
    let text = answer(http.get(format!("{base_url}/account")), Some(key)).await?;
    serde_json::from_str(&text).map_err(|_| unexpected())
}

pub async fn profile(http: &Client, base_url: &str, key: &SecretString) -> CommandResult<Profile> {
    let text = answer(http.get(format!("{base_url}/profile")), Some(key)).await?;
    let mut profile: Profile = serde_json::from_str(&text).map_err(|_| unexpected())?;
    profile.picture = profile.picture.filter(|picture| safe_picture(picture));
    Ok(profile)
}

/// Deletes the account on the server for good. The token stops working with it.
pub async fn delete_account(
    http: &Client,
    base_url: &str,
    key: &SecretString,
) -> CommandResult<()> {
    answer(http.delete(format!("{base_url}/account")), Some(key))
        .await
        .map(|_| ())
}

pub async fn offers(http: &Client, base_url: &str) -> CommandResult<Offers> {
    let text = answer(http.get(format!("{base_url}/plans")), None).await?;
    serde_json::from_str(&text).map_err(|_| unexpected())
}

fn payment_page(text: &str) -> Option<Url> {
    #[derive(Deserialize)]
    struct Page {
        url: Url,
    }

    let Page { url } = serde_json::from_str(text).ok()?;
    let host = url.host_str()?;
    let known = host == PAYMENT_SITE
        || host
            .strip_suffix(PAYMENT_SITE)
            .is_some_and(|start| start.ends_with('.'));
    (known && url.scheme() == "https").then_some(url)
}

pub async fn checkout(
    http: &Client,
    base_url: &str,
    key: &SecretString,
    item: &str,
) -> CommandResult<Url> {
    let request = http
        .post(format!("{base_url}/checkout"))
        .json(&json!({ "item": item }));
    payment_page(&answer(request, Some(key)).await?).ok_or_else(unexpected)
}

pub async fn portal(http: &Client, base_url: &str, key: &SecretString) -> CommandResult<Url> {
    let text = answer(http.post(format!("{base_url}/portal")), Some(key)).await?;
    payment_page(&text).ok_or_else(unexpected)
}

pub fn open_payment_page(page: &Url) -> CommandResult<()> {
    if open_page(page.as_str()) {
        Ok(())
    } else {
        Err(CommandError::new(
            PAGE_FAILED,
            "The payment page could not be opened.",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn query(url: &Url, name: &str) -> String {
        url.query_pairs()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
            .expect("query value")
    }

    /// Answers each request of the app with the next of these and hands over what it was sent.
    async fn server(
        replies: Vec<(u16, &'static str)>,
    ) -> (String, tokio::task::JoinHandle<Vec<String>>) {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let address = format!("http://{}/v1", listener.local_addr().expect("address"));
        let running = tokio::spawn(async move {
            let mut seen = Vec::new();
            for (status, body) in replies {
                let (mut stream, _) = listener.accept().await.expect("accept");
                let mut bytes = Vec::new();
                let mut buffer = [0_u8; 4096];
                while !(bytes.ends_with(b"}")
                    || bytes.starts_with(b"GET") && bytes.ends_with(b"\r\n\r\n"))
                {
                    let read = stream.read(&mut buffer).await.expect("read");
                    assert!(read > 0);
                    bytes.extend_from_slice(&buffer[..read]);
                }
                let reply = format!(
                    "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                stream.write_all(reply.as_bytes()).await.expect("write");
                seen.push(String::from_utf8(bytes).expect("text"));
            }
            seen
        });
        (address, running)
    }

    /// Signs in, with a browser that comes back with this.
    async fn come_back(base_url: &str, result: &'static str) -> (CommandResult<SecretString>, Url) {
        let http = Client::builder().no_proxy().build().expect("client");
        let browser = http.clone();
        let opened = std::sync::Arc::new(std::sync::Mutex::new(None));
        let page = std::sync::Arc::clone(&opened);
        let token = sign_in_in_browser(
            &http,
            base_url,
            (Way::Github, "uz"),
            &Cancellation::new(),
            Duration::from_secs(10),
            move |url| {
                *page.lock().expect("lock") = Some(url.clone());
                let back = format!(
                    "http://127.0.0.1:{}/callback?{result}&state={}",
                    query(url, "port"),
                    query(url, "state")
                );
                tokio::spawn(async move { browser.get(back).send().await.expect("answer") });
                Ok(())
            },
        )
        .await;
        let page = opened.lock().expect("lock").take().expect("opened page");
        (token, page)
    }

    #[tokio::test]
    async fn the_browser_brings_a_code_that_becomes_a_token() {
        use base64::Engine;
        use base64::engine::general_purpose::URL_SAFE_NO_PAD;
        use sha2::{Digest, Sha256};
        let (base_url, running) = server(vec![(200, r#"{"token":"kl_test"}"#)]).await;
        let (token, page) = come_back(&base_url, "code=real").await;
        assert_eq!(token.expect("token").expose_secret(), "kl_test");
        assert!(
            page.as_str()
                .starts_with(&format!("{base_url}/sign-in/with/github?"))
        );
        assert_eq!(query(&page, "language"), "uz");

        let seen = running.await.expect("server").remove(0);
        assert!(seen.starts_with("POST /v1/sign-in/app "));
        let body: Value =
            serde_json::from_str(seen.split("\r\n\r\n").nth(1).expect("body")).expect("json");
        assert_eq!(body["code"], "real");
        let verifier = body["verifier"].as_str().expect("verifier");
        assert_eq!(
            query(&page, "challenge"),
            URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
        );
        assert!(!page.as_str().contains(verifier));
    }

    #[tokio::test]
    async fn a_sign_in_that_did_not_work_has_its_own_names() {
        let nowhere = "http://127.0.0.1:1/v1";
        for (result, code) in [
            ("error=cancelled", "sign_in_cancelled"),
            ("error=unverified", "kloster_email_unverified"),
            ("error=anything", "kloster_sign_in_failed"),
        ] {
            let (token, _) = come_back(nowhere, result).await;
            assert_eq!(token.expect_err("no token").code, code);
        }
        let (base_url, _running) = server(vec![(400, r#"{"error":{"name":"code_wrong"}}"#)]).await;
        let (token, _) = come_back(&base_url, "code=old").await;
        assert_eq!(token.expect_err("no token").code, "kloster_sign_in_failed");
    }

    #[tokio::test]
    async fn unknown_ways_to_sign_in_are_left_out() {
        let (base_url, _running) = server(vec![(
            200,
            r#"{"ways":["github","new",5,"google"],"email":false}"#,
        )])
        .await;
        let http = Client::builder().no_proxy().build().expect("client");
        assert_eq!(
            ways(&http, &base_url).await.expect("ways"),
            Ways {
                ways: vec![Way::Github, Way::Google],
                email: false,
            }
        );
    }

    #[test]
    fn only_a_page_of_the_shop_is_opened() {
        let opened = |url: &str| payment_page(&json!({ "url": url }).to_string()).is_some();
        assert!(opened(
            "https://test.checkout.dodopayments.com/session/cks_1"
        ));
        assert!(opened("https://dodopayments.com/"));
        assert!(!opened("http://checkout.dodopayments.com/"));
        assert!(!opened("https://notdodopayments.com/"));
        assert!(!opened("https://dodopayments.com.bad.example/"));
        assert!(!opened("https://dodopayments.com@bad.example/"));
        assert!(!opened("file:///C:/Windows/System32/calc.exe"));
        assert!(payment_page("{}").is_none());
    }

    #[test]
    fn the_token_goes_only_to_a_safe_address() {
        assert_eq!(
            api_address("https://api.example.com/").as_deref(),
            Some("https://api.example.com/v1")
        );
        assert_eq!(
            api_address("http://127.0.0.1:8787").as_deref(),
            Some("http://127.0.0.1:8787/v1")
        );
        assert_eq!(api_address("http://192.168.1.5:8787"), None);
        assert_eq!(api_address("http://api.example.com"), None);
        assert_eq!(api_address(""), None);
    }

    #[test]
    fn refusals_get_our_own_codes() {
        let code = |name: &str| {
            let body = json!({ "error": { "code": 402, "name": name, "message": "x" } });
            refusal(&body.to_string()).map(|error| error.code)
        };
        assert_eq!(code("plan_needed").as_deref(), Some("kloster_plan_needed"));
        assert_eq!(code("own_limit").as_deref(), Some("kloster_own_limit"));
        assert_eq!(code("model_busy").as_deref(), Some("provider_rate_limited"));
        assert_eq!(
            code("plan_running").as_deref(),
            Some("kloster_plan_running")
        );
        assert_eq!(code("something_new"), None);
        assert!(refusal("not json").is_none());
    }

    #[test]
    fn only_a_small_picture_without_scripts_is_shown() {
        for kind in ["png", "jpeg", "gif", "webp"] {
            assert!(safe_picture(&format!(
                "data:image/{kind};base64,iVBORw0KGgo="
            )));
        }
        for wrong in [
            "",
            "https://example.com/a.png",
            "data:image/svg+xml;base64,PHN2Zz4=",
            "data:text/html;base64,PHA+",
            "data:image/png;base64,",
            "data:image/png;base64,a\" onerror=\"x",
        ] {
            assert!(!safe_picture(wrong), "{wrong}");
        }
        let large = "a".repeat(MAX_PICTURE_LENGTH);
        assert!(!safe_picture(&format!("data:image/png;base64,{large}")));
    }

    #[test]
    fn account_is_read_from_the_server_and_shown_in_camel_case() {
        let account: Account = serde_json::from_value(json!({
            "email": "ali@example.com",
            "plan": "pro",
            "plan_until": "2027-01-26T10:00:00Z",
            "credits": { "free": 5, "paid": 7, "pack": 2 },
            "month": [{ "model": "a/b", "requests": 3, "cost": 41 }],
            "grants": []
        }))
        .expect("account");
        let shown = serde_json::to_value(&account).expect("json");
        assert_eq!(shown["planUntil"], "2027-01-26T10:00:00Z");
        assert_eq!(shown["credits"]["paid"], 7);
        assert_eq!(shown["credits"]["pack"], 2);
        assert_eq!(shown["month"][0]["cost"], 41);
        assert_eq!(shown["payments"], false);
        assert_eq!(shown["subscription"], Value::Null);
        assert_eq!(shown.as_object().expect("object").len(), 7);

        let subscription: Subscription = serde_json::from_value(json!({
            "plan": "pro", "status": "active", "ends": true, "next_payment": "2027-01-26T10:00:00Z"
        }))
        .expect("subscription");
        let shown = serde_json::to_value(&subscription).expect("json");
        assert_eq!(shown["nextPayment"], "2027-01-26T10:00:00Z");
    }
}
