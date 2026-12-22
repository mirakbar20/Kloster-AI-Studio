# UI captures

Current-state renders of the Phase 1 workspace. Browser captures were taken with headless Microsoft
Edge through the Chrome DevTools Protocol against the Vite preview; `08` is the native Tauri window.

| File                            | Viewport                | Shows                                                |
| ------------------------------- | ----------------------- | ---------------------------------------------------- |
| `01-home.png`                   | 1440×900                | Home in the browser preview, composer, sending off   |
| `02-projects.png`               | 1440×900                | Projects empty state with native-grant guidance      |
| `03-settings.png`               | 1440×900                | Appearance, provider setup, agent guardrails         |
| `04-settings-context-panel.png` | 1440×900                | Context/Changes panel, project/mode/context policy   |
| `05-home-collapsed-sidebar.png` | 1440×900                | Icon rail with floating expand control               |
| `06-home-mobile.png`            | 390×844                 | Mobile home layout                                   |
| `07-mobile-navigation.png`      | 390×844                 | Mobile sidebar overlay and backdrop                  |
| `08-native-window.png`          | 1584×972 (native, 125%) | Tauri window with native title bar and rendered Home |
| `09-git-panel.png`              | 1600×1000 (native)      | Read-only Git tab with staged and worktree diff      |
| `10-changes-panel.png`          | 1600×1000 (native)      | Staged change review with diff and approval actions  |
| `11-commands-panel.png`         | 1600×1000 (native)      | Completed `cargo test` with parsed test summary      |
| `12-agent-activity.png`         | 1600×1000 (native)      | Conversations with live native-tool Agent activity   |
| `13-home-tasks.png`             | 1440×900 (test host)    | Home with chats waiting for a decision and recent    |
| `14-chat-approval.png`          | 1440×900 (test host)    | File change reviewed and approved in the chat        |

Captures `01`–`07` were refreshed in Chromium from the current build on 2026-12-22. `13`–`14` come from
the Playwright mock host with made-up chats and code, because the browser preview has no project data.
The native captures `08`–`12` are older than the conversation-first layout and still need a retake on
Windows. The composer sends in Ask
mode from Chat, and Edit/Agent modes stage changes for review; this browser preview uses real empty
states and never simulates provider data. `08` is the initial native-window baseline; `09`–`10` are
native captures of the Git, Changes, Commands, and Agent panels from 2026-12-16. See the current
[README](../../../README.md) and [roadmap](../../roadmap.md).
