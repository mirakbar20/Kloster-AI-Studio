# UI captures

Renders of the desktop app. All captures except `08`–`12` were taken in Chromium on 2026-12-23.

| File                            | Viewport                | Shows                                                   |
| ------------------------------- | ----------------------- | ------------------------------------------------------- |
| `01-home.png`                   | 1440×900                | Home in the browser preview, where sending is off       |
| `02-projects.png`               | 1440×900                | Projects in the browser preview                         |
| `03-settings.png`               | 1440×900                | Settings: language, models and keys, approvals          |
| `04-settings-side-panel.png`    | 1440×900                | Side panel next to Settings                             |
| `05-home-collapsed-sidebar.png` | 1440×900                | Home with the narrow sidebar                            |
| `06-home-mobile.png`            | 390×844                 | Home in a phone-sized window                            |
| `07-mobile-navigation.png`      | 390×844                 | Menu in a phone-sized window                            |
| `08-native-window.png`          | 1584×972 (native, 125%) | Old layout: Tauri window with its native title bar      |
| `09-git-panel.png`              | 1600×1000 (native)      | Old layout: read-only Git tab                           |
| `10-changes-panel.png`          | 1600×1000 (native)      | Old layout: review of a proposed change                 |
| `11-commands-panel.png`         | 1600×1000 (native)      | Old layout: finished `cargo test` with its test summary |
| `12-agent-activity.png`         | 1600×1000 (native)      | Old layout: live activity of an Agent task              |
| `13-home-tasks.png`             | 1440×900 (test host)    | Home with a task that waits for a decision              |
| `14-chat-approval.png`          | 1440×900 (test host)    | A proposed file change beside the conversation          |
| `15-first-start.png`            | 1440×900 (test host)    | First start, step 2: connecting a model                 |
| `16-first-start-russian.png`    | 1440×900 (test host)    | The same step in Russian                                |
| `17-first-start-uzbek.png`      | 1440×900 (test host)    | The same step in Uzbek                                  |

`01`–`07` show the Vite preview, which has no project data and never makes up answers. `13`–`17` come
from the Playwright mock host with made-up tasks and code. `08`–`12` are native Windows captures from
December 2026 with the previous layout, and they still need a retake on Windows.
