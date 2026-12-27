# ADR-0023: Ollama, signing in to OpenRouter, and known services

Status: Accepted — December 2026. Builds on ADR-0006 and ADR-0022.

## Context

Open competitors (OpenCode, Cline, Kilo Code) make it easy to start: they find models on the computer and let
people sign in instead of copying a key. Here Ollama worked only as an "own server". On that OpenAI-like address
the size of the context cannot be set: with the default settings of Ollama 0.40 a model starts with 4096 tokens
and refuses a longer task.

## Decision

- **`ollama` is a provider of its own** at the fixed address `http://127.0.0.1:11434`, without a key. The choice
  to use it is a setting. The app never starts, installs, or downloads anything for it.
- It uses Ollama's own API. `num_ctx` follows the size of the request in four steps from 16,384 to 131,072,
  because every change makes Ollama load the model again. Answers are streamed, also with tools.
- Models that Ollama runs on its own servers are left out of the list: the interface says that messages stay on
  this computer.
- **Signing in to OpenRouter** is OAuth with PKCE. The host listens on a random port of `127.0.0.1`, opens
  `https://openrouter.ai/auth` and nothing else, accepts only an answer with its own `state`, exchanges the code,
  and puts the key into the OS vault. The key never reaches React. Waiting ends after ten minutes, on Cancel, or
  when the form closes. Pasting a key still works.
- **Known services** (Alibaba, DeepSeek, Groq, Mistral, Moonshot, xAI, Z.AI, LM Studio) only fill in the address
  of the "own server". One of them can be connected at a time; for many companies there is OpenRouter.
- `reasoning_content`, which DeepSeek and Kimi want back next to tool calls, is recorded and sent back in the
  same way as the signed reasoning of other providers.
- Signing in with a ChatGPT or Claude subscription, as some competitors offer, is not added. It needs the
  permission of those companies.

## Consequences

- Small local models make more mistakes, and a large context needs more memory. The interface says that they are
  weaker and slower; lack of memory has its own error text.
- Checked with a real Ollama 0.40.22 and `qwen3.5:4b`: a task of 8,866 tokens and a tool call. Signing in was
  checked against a local server and, on 27 December 2026, by the owner with a real OpenRouter account on Windows.
  The known services were checked only by their answer to a wrong key. A real account of each is still to be tried.
