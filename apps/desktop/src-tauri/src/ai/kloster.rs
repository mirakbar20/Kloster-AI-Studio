//! The server that gives models without a key of one's own (`apps/server`, ADR-0024). Signing in gives
//! a token, which lives in the OS vault like a key and never reaches React.

use super::config::{ensure_key_transport, normalize_base_url};
use super::errors::{http_error, network_error};
use super::openrouter_sign_in::open_page;
use super::transport::{read_error_text, read_limited_text};
use super::types::ProviderId;
use crate::error::{CommandError, CommandResult};
use reqwest::{Client, RequestBuilder, StatusCode};
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::OnceLock;
use std::time::Duration;
use url::Url;

const TIMEOUT: Duration = Duration::from_secs(30);
const PAGE_FAILED: &str = "kloster_payment_failed";
/// The shop that takes the money. Nothing else is ever opened from an answer of the server.
const PAYMENT_SITE: &str = "dodopayments.com";

/// The address that this build was made for. Without one the app does not offer Kloster models.
/// A build for development also takes it from the environment when it starts.
pub fn base_url() -> Option<&'static str> {
    static ADDRESS: OnceLock<Option<String>> = OnceLock::new();

    ADDRESS
        .get_or_init(|| {
            let running = if cfg!(debug_assertions) {
                std::env::var("KLOSTER_SERVER").ok()
            } else {
                None
            };
            running
                .or_else(|| option_env!("KLOSTER_SERVER").map(str::to_string))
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
            "This version of the app has no Kloster models.",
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

pub async fn sign_in(
    http: &Client,
    base_url: &str,
    email: &str,
    code: &str,
) -> CommandResult<SecretString> {
    #[derive(Deserialize)]
    struct SignedIn {
        token: String,
    }

    // The account page of the website lists the signed-in devices, and this tells them apart.
    let body = json!({ "email": email, "code": code, "system": std::env::consts::OS });
    let text = answer(http.post(format!("{base_url}/sign-in")).json(&body), None).await?;

    serde_json::from_str::<SignedIn>(&text)
        .ok()
        .filter(|signed_in| !signed_in.token.trim().is_empty())
        .map(|signed_in| SecretString::from(signed_in.token))
        .ok_or_else(unexpected)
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
