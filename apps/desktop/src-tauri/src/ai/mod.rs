pub mod answer_limit;
pub mod assembly;
pub mod browser_sign_in;
pub mod catalog;
pub mod commands;
pub mod config;
pub mod errors;
pub mod kloster;
pub mod ollama;
pub mod openai_responses;
pub mod openrouter_sign_in;
pub mod parsers;
pub mod payloads;
pub mod sse;
pub mod transport;
pub mod turn_store;
pub mod turns;
pub mod types;
pub mod vault;

#[cfg(test)]
mod transport_tests;

use crate::error::{CommandError, CommandResult};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::Notify;

pub struct Cancellation {
    cancelled: AtomicBool,
    notify: Notify,
}

impl Cancellation {
    pub(crate) fn new() -> Self {
        Self {
            cancelled: AtomicBool::new(false),
            notify: Notify::new(),
        }
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::Relaxed)
    }

    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.notify.notify_one();
    }

    pub async fn notified(&self) {
        self.notify.notified().await;
    }
}

pub struct AiRuntime {
    pub http: reqwest::Client,
    cancellations: Mutex<HashMap<String, Arc<Cancellation>>>,
}

impl AiRuntime {
    pub fn new() -> CommandResult<Self> {
        // Redirects are refused: custom key headers and the prompt itself would follow them to
        // another host.
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(15))
            .user_agent(concat!("KlosterAIStudio/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|_| {
                CommandError::new(
                    "network_init_failed",
                    "Could not initialize the provider HTTP client.",
                )
            })?;

        Ok(Self {
            http,
            cancellations: Mutex::new(HashMap::new()),
        })
    }

    pub fn begin_stream(&self, request_id: &str) -> CommandResult<Arc<Cancellation>> {
        let mut cancellations = self.cancellations.lock().map_err(|_| {
            CommandError::new("internal_error", "The provider runtime is unavailable.")
        })?;

        if cancellations.contains_key(request_id) {
            return Err(CommandError::new(
                "duplicate_request",
                "A stream with this request id is already running.",
            ));
        }

        let cancellation = Arc::new(Cancellation::new());
        cancellations.insert(request_id.to_string(), cancellation.clone());

        Ok(cancellation)
    }

    pub fn finish_stream(&self, request_id: &str) {
        if let Ok(mut cancellations) = self.cancellations.lock() {
            cancellations.remove(request_id);
        }
    }

    pub fn is_streaming(&self) -> bool {
        self.cancellations
            .lock()
            .is_ok_and(|cancellations| !cancellations.is_empty())
    }

    pub fn cancel_stream(&self, request_id: &str) -> bool {
        let Ok(cancellations) = self.cancellations.lock() else {
            return false;
        };

        let Some(cancellation) = cancellations.get(request_id) else {
            return false;
        };

        cancellation.cancel();
        true
    }
}
