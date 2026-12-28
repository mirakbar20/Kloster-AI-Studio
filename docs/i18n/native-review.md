# Native-speaker review of texts

A machine translation is a draft. Before the first release, a native speaker of each language reads
the interface, the installer, the beta pages, and (for the website languages) the legal pages. This
page tells the reviewer what to check and where to change it.

## Current status

| Part | Languages | Status |
| --- | --- | --- |
| Desktop interface | English, Russian, Uzbek | Existing texts; `countsUnclear` and several wording passages added. Needs native review. |
| Desktop interface | Spanish, Turkish, Simplified Chinese | Machine-assisted first pass, with manual fixes to common actions, Settings, problem report, and approval/command wording. Needs full native review. |
| Everything: app, dialogs, installer, website with its legal pages, emails, README | German, French, Brazilian Portuguese, Japanese, Korean | Machine-assisted first pass (ADR-0031). Needs full native review. The Windows installer uses the built-in NSIS texts; it was not yet built and opened in these languages. |
| README | Uzbek, Spanish, Turkish, Simplified Chinese | Machine-assisted first pass. Needs native review. |
| Host system dialogs | All eleven | Written in `interface_language.rs`; lines fit the dialog width tests. Needs native review on the real Windows/macOS dialogs. |
| Windows installer | First six | NSIS built-in texts for English, Russian, Spanish, Turkish, Simplified Chinese; custom `installer/Uzbek.nsh`. Uzbek is scanned for Cyrillic and wrong apostrophes; native review and one real install per language are still needed. |
| Beta pages | English, Russian, Uzbek, Spanish, Turkish, Simplified Chinese | `docs/beta/testers.*.md`; Spanish, Turkish, and Chinese added for this round. Needs native review. |
| Website terms | English, Russian, Uzbek | Updated for the proprietary license. Needs native review. |
| Website guides and home | English, Russian, Uzbek | Needs native review. |
| Whole website, emails of the server | Spanish, Turkish, Simplified Chinese | Machine-assisted first pass (ADR-0029), the legal pages included. Needs full native review. |

## What to check in each language

1. **First start and Settings:** language picker, three steps, model connection, report section,
   reset view, update section. Buttons must fit at 100% and 125% Windows scaling and at 390px and
   1440px wide browser widths.
2. **Core work:** Home, project registry, file tree/preview, Ask chat, composer modes (Ask / Edit /
   Agent), Agent workflow, changes, commands, verification results, completion labels.
3. **Errors and safety:** wrong key, missing model, outside-project path, rejected change, command
   refusal, timeout, unknown outcome, stale verification, no-test output. These must be plain and
   unambiguous; never call a user-attested result "verified".
4. **Numbers and values:** search for `2` in dynamic texts; plural forms should sound natural, and
   file names, paths, numbers, and model names must stay unchanged.
5. **Installer:** open the setup in the chosen language, check welcome, folder page, install button,
   finish page, uninstall caption, and the "app is running" text. Do not change NSIS built-in
   languages without checking Tauri's bundled language name.
6. **Beta page:** use `docs/beta/testers.<language>.md`; the labels in the page must match the app
   language you just reviewed. Keep the invitation text in `docs/beta/recruitment.md` in sync.
7. **Website terms:** read the relevant `apps/site/src/content/<lang>/terms.md`; do not translate the
   license into a more permissive promise.

## Corrected after 0.2.2

On 2026-12-28 every Spanish, Turkish, and Chinese text of the app was compared with the English one, and the wrong
ones were rewritten. This was not done by native speakers, so the table at the end is still open.

The website uses the new names and pictures since 0.2.3. These names changed:

| Language | In 0.2.2 | Since 0.2.3 |
| --- | --- | --- |
| es | Esperando por ti | Esperan tu respuesta |
| es | Limpiar la lista | Vaciar la lista |
| tr | Yanıtı devam ettir | Yanıta devam et |
| tr | Hazır oluyorsunuz | Sizi bekleyenler |
| tr | Detaylar | Ayrıntılar |
| tr | Devam Et | Devam et |
| tr | Dosyaya yazın | Dosyaya yaz |
| tr | Yazmayın | Yazma |
| tr | Model ve anahtarlar | Modeller ve anahtarlar |
| tr | Güncelleme ve yeniden başlatma | Güncelle ve yeniden başlat |
| zh | 等待中 (home page) | 等待您处理 |
| zh | 不要写入 | 不写入 |

## Where the texts live

- Base interface areas: `apps/desktop/src/i18n/areas/*.ts` (`en`, `ru`, `uz` are side by side).
- New interface locales: `apps/desktop/src/i18n/locales/*.ts` (full `Messages`
  objects; missing keys or wrong function signatures fail TypeScript).
- Language names and system locale mapping: `apps/desktop/src/i18n/language.ts`.
- Host dialogs: `apps/desktop/src-tauri/src/interface_language.rs` and the strings used in
  `native_dialog.rs`.
- Windows installer: `apps/desktop/src-tauri/installer/Uzbek.nsh` and the `nsis.languages` list in
  `apps/desktop/src-tauri/tauri.conf.json`.
- Beta pages: `docs/beta/testers.*.md`, `docs/beta/recruitment.md`, `docs/beta/test-plan.md`.
- Website terms: `apps/site/src/content/<language>/terms.md`. Website texts: `apps/site/src/text/*.ts`.
- README: `README.md` and `README.<language>.md`. The headings are pictures from `scripts/brand/readme.mjs`.

## Terminology to keep consistent

The five newest languages address the reader so: German "du", French "vous", Portuguese "você", Japanese です／ます,
Korean 합니다/세요.

| | German | French | Portuguese | Japanese | Korean |
| --- | --- | --- | --- | --- | --- |
| Ask / Edit / Agent | Fragen / Bearbeiten / Agent | Question / Édition / Agent | Perguntar / Editar / Agente | 質問 / 編集 / エージェント | 질문 / 편집 / 에이전트 |
| Task | Aufgabe | tâche | tarefa | タスク | 작업 |
| Change | Änderung | modification | mudança | 変更 | 변경 |
| Command | Befehl | commande | comando | コマンド | 명령 |
| Autopilot | Autopilot | pilote automatique | piloto automático | オートパイロット | 자동 실행 |

| Concept | Guidance |
| --- | --- |
| Task | One user request in the app (Spanish "tarea", Turkish "görev", Chinese "任务"). |
| Change | A proposed file diff, not "patch" in the interface (Spanish "cambio", Turkish "değişiklik", Chinese "更改"). |
| Command | A shell command proposed by the agent (Spanish "comando", Turkish "komut", Chinese "命令"). |
| Verification | A check backed by an observed exit; "user-attested" must never look like observed success. |
| Approval | A person's explicit decision. Do not use a word that implies automatic permission. |

Keep product and technology names unchanged: Kloster AI Studio, GitHub, Git, npm, pnpm, Rust, Tauri,
Cargo, SQLite, Windows, macOS, Linux, Python, Node.js, JSON, Markdown, API, URL, and model/provider
names. Keep placeholders `{0}`, `{1}` in dynamic functions.

## Fix and verify

1. Edit the relevant file above; keep the same keys and function signatures.
2. For Spanish, Turkish, or Chinese, also replace the matching translation in the local cache if you
   regenerate from `D:\kloster-build\tmp`; normal edits go directly into the locale file.
3. Run:
   - `pnpm --filter @kloster/desktop exec vitest run src/i18n/i18n.test.ts --maxWorkers=1`
   - `pnpm --filter @kloster/desktop exec vitest run --maxWorkers=2`
   - `pnpm --filter @kloster/desktop lint` and `typecheck`
   - `pnpm --filter @kloster/site test`
   - `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` for dialog edits
4. For an installer text edit, run a debug NSIS build and check the real setup screens in Windows.

## Sign-off

Fill one line per language after a native speaker has read the interface, installer, and beta page.
Do not mark a language done from machine translation alone.

| Language | Reviewer | Date | Scope | Notes / follow-ups |
| --- | --- | --- | --- | --- |
| English | | | | |
| Русский | | | | |
| Oʻzbekcha | | | | |
| Español | | | | |
| Türkçe | | | | |
| 简体中文 | | | | |
| Deutsch | | | | |
| Français | | | | |
| Português (Brasil) | | | | |
| 日本語 | | | | |
| 한국어 | | | | |
