use crate::ai::Cancellation;
use crate::ai::transport::stream_chat;
use crate::ai::types::{AiEvent, ChatMessage, ChatRole, ProviderId, StreamRequest};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};
use std::thread;

#[tokio::test]
async fn streams_openai_compatible_sse_end_to_end() {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    let address = listener.local_addr().expect("test server address");

    let server = thread::spawn(move || {
        let (mut socket, _) = listener.accept().expect("accept request");
        let mut request_bytes = [0u8; 4096];
        let _ = socket.read(&mut request_bytes);

        let body = concat!(
            "data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":3,\"completion_tokens\":1}}\n\n",
            "data: [DONE]\n\n"
        );
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n{body}"
        );

        socket
            .write_all(response.as_bytes())
            .expect("write response");
        socket.flush().expect("flush response");
    });

    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let request = StreamRequest {
        provider: ProviderId::OpenaiCompatible,
        model: "model-1".to_string(),
        messages: vec![ChatMessage {
            role: ChatRole::User,
            content: "hello".to_string(),
            tool_calls: Vec::new(),
            tool_call_id: None,
            tool_name: None,
        }],
        system_instructions: None,
        settings: None,
        tools: None,
    };
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&events);

    let outcome = stream_chat(
        &client,
        &request,
        &format!("http://{address}"),
        None,
        &Cancellation::new(),
        move |event| {
            sink.lock().expect("events lock").push(event);
            Ok(())
        },
    )
    .await
    .expect("stream completion");

    server.join().expect("server thread");

    assert_eq!(outcome.stop_reason.as_deref(), Some("stop"));
    assert_eq!(outcome.input_tokens, Some(3));
    assert_eq!(outcome.output_tokens, Some(1));

    let events = events.lock().expect("events lock");
    assert!(
        events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == "Hello"))
    );
    assert!(events.iter().any(|event| matches!(
        event,
        AiEvent::Usage {
            input_tokens: Some(3),
            output_tokens: Some(1)
        }
    )));
}
