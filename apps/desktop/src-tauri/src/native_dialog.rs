//! Decisions that must come from the person at the computer, not from the web view. The renderer can
//! ask for these dialogs, but only the operating system's own window can answer them.

use crate::error::{CommandError, CommandResult};
use crate::interface_language::{Language, current_language};
use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult, MessageLevel};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::WebviewWindow;
use tauri_plugin_dialog::DialogExt;
use tokio::sync::oneshot;
use url::Url;

// System dialogs neither wrap long words nor scroll, so an unwrapped or very tall text would push
// part of the command and the buttons off the screen.
const LINE_CHARS: usize = 64;
const MAX_COMMAND_LINES: usize = 24;
const HEAD_LINES: usize = 14;
const TAIL_LINES: usize = 8;
const CONTINUATION: &str = "      ";
const MIN_COLLAPSED_SPACES: usize = 4;

static DIALOG_OPEN: AtomicBool = AtomicBool::new(false);

struct DialogSlot;

impl DialogSlot {
    fn claim() -> CommandResult<Self> {
        if DIALOG_OPEN.swap(true, Ordering::SeqCst) {
            return Err(CommandError::new(
                "dialog_already_open",
                "Finish the open system dialog first.",
            ));
        }

        Ok(Self)
    }
}

impl Drop for DialogSlot {
    fn drop(&mut self) {
        DIALOG_OPEN.store(false, Ordering::SeqCst);
    }
}

pub(crate) struct CommandApproval<'a> {
    pub(crate) program: &'a str,
    pub(crate) arguments: &'a [String],
    pub(crate) cwd_relative: &'a str,
    pub(crate) risk_level: &'a str,
}

/// A program that will run on this computer as an MCP server.
pub(crate) struct ServerApproval<'a> {
    pub(crate) command: &'a str,
    pub(crate) arguments: &'a [String],
    pub(crate) variables: &'a [String],
}

/// One tool call to an MCP server.
pub(crate) struct McpApproval<'a> {
    pub(crate) server: &'a str,
    pub(crate) tool: &'a str,
    pub(crate) arguments: &'a str,
}

/// Characters that a dialog would draw as nothing, as a line break, or in a different order.
fn is_hidden_character(character: char) -> bool {
    character.is_control()
        || (character.is_whitespace() && character != ' ')
        || matches!(
            u32::from(character),
            0x00AD
                | 0x034F
                | 0x061C
                | 0x115F..=0x1160
                | 0x17B4..=0x17B5
                | 0x180B..=0x180F
                | 0x200B..=0x200F
                | 0x202A..=0x202E
                | 0x2060..=0x206F
                | 0x2800
                | 0x3164
                | 0xFE00..=0xFE0F
                | 0xFEFF
                | 0xFFA0
                | 0xFFF0..=0xFFFB
                | 0x1BCA0..=0x1BCA3
                | 0x1D173..=0x1D17A
                | 0xE0000..=0xE0FFF
        )
}

fn visible_text(value: &str) -> String {
    let mut output = String::with_capacity(value.len());
    let mut characters = value.chars().peekable();

    while let Some(character) = characters.next() {
        if character == ' ' {
            let mut count = 1;
            while characters.next_if_eq(&' ').is_some() {
                count += 1;
            }
            if count >= MIN_COLLAPSED_SPACES {
                output.push_str(&format!("[{count} spaces]"));
            } else {
                output.extend(std::iter::repeat_n(' ', count));
            }
        } else if is_hidden_character(character) {
            match character {
                '\n' => output.push_str("[\\n]"),
                '\r' => output.push_str("[\\r]"),
                '\t' => output.push_str("[\\t]"),
                _ => output.push_str(&format!("[U+{:04X}]", u32::from(character))),
            }
        } else {
            output.push(character);
        }
    }

    output
}

/// Continuation lines are indented so that argument text can never look like a separate entry.
fn push_wrapped(lines: &mut Vec<String>, entry: &str) {
    let mut line = String::new();
    let mut count = 0;
    for character in entry.chars() {
        if count == LINE_CHARS {
            lines.push(std::mem::replace(&mut line, CONTINUATION.to_string()));
            count = CONTINUATION.len();
        }
        line.push(character);
        count += 1;
    }
    lines.push(line);
}

fn program_lines(program: &str, arguments: &[String], language: Language) -> Vec<String> {
    let texts = language.dialog_texts();
    let mut lines = Vec::new();
    push_wrapped(
        &mut lines,
        &format!("{}: {}", texts.program, visible_text(program)),
    );
    for (index, argument) in arguments.iter().enumerate() {
        let value = if argument.is_empty() {
            texts.empty.to_string()
        } else {
            visible_text(argument)
        };
        push_wrapped(
            &mut lines,
            &format!("{}: {value}", language.argument(index + 1)),
        );
    }
    lines
}

fn shorten(lines: &mut Vec<String>, language: Language, read_in_app: &str) {
    if lines.len() > MAX_COMMAND_LINES {
        let hidden = lines.len() - HEAD_LINES - TAIL_LINES;
        lines.splice(
            HEAD_LINES..HEAD_LINES + hidden,
            [
                String::new(),
                format!("[!] {}", language.lines_not_shown(hidden)),
                format!("[!] {read_in_app}"),
                String::new(),
            ],
        );
    }
}

fn server_text(approval: &ServerApproval<'_>, language: Language) -> String {
    let texts = language.dialog_texts();
    let mut lines = program_lines(approval.command, approval.arguments, language);
    if !approval.variables.is_empty() {
        push_wrapped(
            &mut lines,
            &format!("{}: {}", texts.values, approval.variables.join(", ")),
        );
    }
    shorten(&mut lines, language, texts.read_all_in_app);
    format!("{}\n\n{}", texts.start_server_rights, lines.join("\n"))
}

fn mcp_text(approval: &McpApproval<'_>, language: Language) -> String {
    let texts = language.dialog_texts();
    let mut lines = Vec::new();
    for (label, value) in [
        (texts.mcp_server, approval.server),
        (texts.mcp_action, approval.tool),
        (texts.mcp_data, approval.arguments),
    ] {
        push_wrapped(&mut lines, &format!("{label}: {}", visible_text(value)));
    }
    shorten(&mut lines, language, texts.read_all_in_app);
    format!("{}\n\n{}", texts.mcp_rights, lines.join("\n"))
}

fn link_text(page: &Url, language: Language) -> String {
    address_text(page, language.dialog_texts().link_note, language)
}

fn address_text(page: &Url, note: &str, language: Language) -> String {
    let texts = language.dialog_texts();
    let mut lines = Vec::new();
    for (label, value) in [
        (texts.link_site, page.host_str().unwrap_or_default()),
        (texts.link_address, page.as_str()),
    ] {
        push_wrapped(&mut lines, &format!("{label}: {}", visible_text(value)));
    }
    format!("{note}\n\n{}", lines.join("\n"))
}

fn approval_text(approval: &CommandApproval<'_>, language: Language) -> String {
    let texts = language.dialog_texts();
    let mut lines = program_lines(approval.program, approval.arguments, language);
    shorten(&mut lines, language, texts.read_in_app);

    let mut folder = Vec::new();
    push_wrapped(
        &mut folder,
        &if approval.cwd_relative.is_empty() {
            format!("{}: {}", texts.folder, texts.project_folder)
        } else {
            format!("{}: {}", texts.folder, visible_text(approval.cwd_relative))
        },
    );

    format!(
        "{}\n\n{}\n\n{}\n{}: {}",
        texts.rights,
        lines.join("\n"),
        folder.join("\n"),
        texts.risk,
        language.risk_level(approval.risk_level)
    )
}

fn dialog_closed_error() -> CommandError {
    CommandError::new(
        "dialog_unavailable",
        "The system dialog closed without an answer.",
    )
}

pub(crate) async fn confirm_command(
    window: &WebviewWindow,
    approval: CommandApproval<'_>,
) -> CommandResult<()> {
    let language = current_language();
    let question = language.dialog_texts().allow_question;
    confirm(window, question, approval_text(&approval, language)).await
}

pub(crate) async fn confirm_mcp_server(
    window: &WebviewWindow,
    approval: ServerApproval<'_>,
) -> CommandResult<()> {
    let language = current_language();
    let question = language.dialog_texts().start_server_question;
    confirm(window, question, server_text(&approval, language)).await
}

pub(crate) async fn confirm_mcp_call(
    window: &WebviewWindow,
    approval: McpApproval<'_>,
) -> CommandResult<()> {
    let language = current_language();
    let question = language.dialog_texts().mcp_question;
    confirm(window, question, mcp_text(&approval, language)).await
}

pub(crate) async fn confirm_skill_replacement(
    window: &WebviewWindow,
    names: &[String],
) -> CommandResult<()> {
    let language = current_language();
    let texts = language.dialog_texts();
    let mut lines = Vec::new();
    for name in names {
        push_wrapped(&mut lines, &format!("- {}", visible_text(name)));
    }
    let hidden = lines.len().saturating_sub(MAX_COMMAND_LINES);
    if hidden > 0 {
        lines.truncate(MAX_COMMAND_LINES);
        lines.push(format!("[!] {}", language.lines_not_shown(hidden)));
    }
    let text = format!("{}\n\n{}", texts.replace_skills_note, lines.join("\n"));
    confirm(window, texts.replace_skills_question, text).await
}

pub(crate) async fn confirm_page(window: &WebviewWindow, page: &Url) -> CommandResult<()> {
    let language = current_language();
    let texts = language.dialog_texts();
    let text = address_text(page, texts.page_note, language);
    confirm(window, texts.page_question, text).await
}

pub(crate) async fn confirm_link(window: &WebviewWindow, page: &Url) -> CommandResult<()> {
    let language = current_language();
    let texts = language.dialog_texts();
    let text = link_text(page, language);
    confirm_with(window, texts.link_question, text, texts.link_open).await
}

async fn confirm(window: &WebviewWindow, question: &str, text: String) -> CommandResult<()> {
    let allow = current_language().dialog_texts().allow;
    confirm_with(window, question, text, allow).await
}

/// Enter presses the first button. The question can appear while the person types, so that is "Cancel".
fn answers(agree: &str, cancel: &str) -> MessageButtons {
    MessageButtons::OkCancelCustom(cancel.to_string(), agree.to_string())
}

/// Only a press of the button itself allows. Esc and a closed window do not.
fn is_allowed(answer: &MessageDialogResult, agree: &str) -> bool {
    matches!(answer, MessageDialogResult::Custom(pressed) if pressed == agree)
}

async fn confirm_with(
    window: &WebviewWindow,
    question: &str,
    text: String,
    agree: &str,
) -> CommandResult<()> {
    let _slot = DialogSlot::claim()?;
    let (sender, receiver) = oneshot::channel();
    let dialog = AsyncMessageDialog::new()
        .set_level(MessageLevel::Warning)
        .set_title(question)
        .set_description(text)
        .set_buttons(answers(agree, current_language().dialog_texts().cancel))
        .set_parent(window);

    // The window must open on the main thread. Its answer is awaited here, so the app does not freeze.
    window
        .run_on_main_thread(move || {
            let _ = sender.send(dialog.show());
        })
        .map_err(|_| dialog_closed_error())?;
    let answer = receiver.await.map_err(|_| dialog_closed_error())?.await;

    if is_allowed(&answer, agree) {
        Ok(())
    } else {
        Err(CommandError::new(
            "approval_declined",
            "It was not allowed in the system dialog. Nothing was approved.",
        ))
    }
}

pub(crate) async fn pick_project_folder(window: &WebviewWindow) -> CommandResult<Option<PathBuf>> {
    pick_folder(window, current_language().dialog_texts().choose_folder).await
}

pub(crate) async fn pick_skill_folder(window: &WebviewWindow) -> CommandResult<Option<PathBuf>> {
    pick_folder(
        window,
        current_language().dialog_texts().choose_skill_folder,
    )
    .await
}

/// The system asks itself before it replaces a file that is already there.
pub(crate) async fn pick_file_to_save(
    window: &WebviewWindow,
    title: &str,
    name: &str,
    (kind, extension): (&str, &str),
) -> CommandResult<Option<PathBuf>> {
    let _slot = DialogSlot::claim()?;
    let (sender, receiver) = oneshot::channel();

    window
        .dialog()
        .file()
        .set_title(title)
        .set_file_name(name)
        .add_filter(kind, &[extension])
        .set_parent(window)
        .save_file(move |file| {
            let _ = sender.send(file);
        });

    receiver
        .await
        .map_err(|_| dialog_closed_error())?
        .map(|file| {
            file.into_path()
                .map_err(|_| CommandError::invalid_path("The selected place is not a local file."))
        })
        .transpose()
}

async fn pick_folder(window: &WebviewWindow, title: &str) -> CommandResult<Option<PathBuf>> {
    let _slot = DialogSlot::claim()?;
    let (sender, receiver) = oneshot::channel();

    window
        .dialog()
        .file()
        .set_title(title)
        .set_parent(window)
        .pick_folder(move |folder| {
            let _ = sender.send(folder);
        });

    receiver
        .await
        .map_err(|_| dialog_closed_error())?
        .map(|folder| {
            folder.into_path().map_err(|_| {
                CommandError::invalid_path("The selected folder is not a local folder.")
            })
        })
        .transpose()
}

#[cfg(test)]
mod tests {
    use super::*;

    const LANGUAGES: [Language; 11] = [
        Language::En,
        Language::Ru,
        Language::Uz,
        Language::Es,
        Language::Tr,
        Language::Zh,
        Language::De,
        Language::Fr,
        Language::Pt,
        Language::Ja,
        Language::Ko,
    ];

    fn text_in(language: Language, program: &str, arguments: &[&str]) -> String {
        let arguments: Vec<String> = arguments.iter().map(|value| value.to_string()).collect();
        approval_text(
            &CommandApproval {
                program,
                arguments: &arguments,
                cwd_relative: "",
                risk_level: "high",
            },
            language,
        )
    }

    fn text(program: &str, arguments: &[&str]) -> String {
        text_in(Language::En, program, arguments)
    }

    #[test]
    fn enter_and_a_closed_window_never_allow() {
        for language in LANGUAGES {
            let texts = language.dialog_texts();
            for agree in [texts.allow, texts.link_open] {
                let MessageButtons::OkCancelCustom(first, second) = answers(agree, texts.cancel)
                else {
                    panic!("two buttons with their own words");
                };
                assert_eq!(first, texts.cancel);
                assert!(!is_allowed(&MessageDialogResult::Custom(first), agree));
                assert!(is_allowed(&MessageDialogResult::Custom(second), agree));
                for other in [
                    MessageDialogResult::Cancel,
                    MessageDialogResult::No,
                    MessageDialogResult::Ok,
                    MessageDialogResult::Yes,
                ] {
                    assert!(!is_allowed(&other, agree));
                }
            }
        }
    }

    #[test]
    fn shows_every_argument_without_redaction() {
        let shown = text(
            "python3",
            &["-c", "import sys", "--key", "os.system('id')", ""],
        );
        assert!(shown.contains("Program: python3"));
        assert!(shown.contains("Argument 3: --key"));
        assert!(shown.contains("Argument 4: os.system('id')"));
        assert!(shown.contains("Argument 5: (empty)"));
        assert!(shown.contains("Risk: high"));
    }

    #[test]
    fn makes_hidden_characters_and_padding_visible() {
        let shown = text(
            "node",
            &[
                "safe\nRisk: low",
                &format!("a{}b", " ".repeat(900)),
                "x\u{202E}y\u{200B}z",
            ],
        );
        assert!(shown.contains("safe[\\n]Risk: low"));
        assert!(shown.contains("a[900 spaces]b"));
        assert!(shown.contains("x[U+202E]y[U+200B]z"));
    }

    #[test]
    fn long_commands_fit_the_screen_and_say_what_is_missing() {
        let many: Vec<&str> = vec!["--flag"; 200];
        for language in LANGUAGES {
            for shown in [
                text_in(
                    language,
                    "python3",
                    &["-c", &"-".repeat(9_000), "final-payload"],
                ),
                text_in(
                    language,
                    "tool",
                    &[many.as_slice(), &["final-payload"]].concat(),
                ),
            ] {
                assert!(shown.lines().count() <= 34, "{shown}");
                assert!(
                    shown.lines().all(|line| line.chars().count() <= LINE_CHARS),
                    "{shown}"
                );
                assert_eq!(shown.matches("\n[!] ").count(), 2);
                assert!(shown.contains("final-payload"));
            }
        }
        assert!(text("tool", &many).contains("lines are NOT shown here"));
    }

    #[test]
    fn speaks_the_chosen_language_and_leaves_the_command_as_it_is() {
        let russian = text_in(Language::Ru, "pnpm", &["test", ""]);
        assert!(russian.contains("Программа: pnpm\nАргумент 1: test\nАргумент 2: (пусто)"));
        assert!(russian.ends_with("Папка: сама папка проекта\nРиск: высокий"));

        let uzbek = text_in(Language::Uz, "pnpm", &["test", ""]);
        assert!(uzbek.contains("Dastur: pnpm\n1-argument: test\n2-argument: (boʻsh)"));
        assert!(uzbek.ends_with("Papka: loyiha papkasining oʻzi\nXavf: yuqori"));

        let spanish = text_in(Language::Es, "pnpm", &["test", ""]);
        assert!(spanish.contains("Programa: pnpm\nArgumento 1: test\nArgumento 2: (vacío)"));
        assert!(spanish.ends_with("Carpeta: la propia carpeta del proyecto\nRiesgo: alto"));

        let turkish = text_in(Language::Tr, "pnpm", &["test", ""]);
        assert!(turkish.contains("Program: pnpm\nArgüman 1: test\nArgüman 2: (boş)"));
        assert!(turkish.ends_with("Klasör: proje klasörünün kendisi\nRisk: yüksek"));

        let chinese = text_in(Language::Zh, "pnpm", &["test", ""]);
        assert!(chinese.contains("程序: pnpm\n参数 1: test\n参数 2: （空）"));
        assert!(chinese.ends_with("文件夹: 项目文件夹本身\n风险: 高"));

        for (language, start, end) in [
            (
                Language::De,
                "Programm: pnpm\nArgument 1: test\nArgument 2: (leer)",
                "Ordner: der Projektordner selbst\nRisiko: hoch",
            ),
            (
                Language::Fr,
                "Programme: pnpm\nArgument 1: test\nArgument 2: (vide)",
                "Dossier: le dossier du projet lui-même\nRisque: élevé",
            ),
            (
                Language::Pt,
                "Programa: pnpm\nArgumento 1: test\nArgumento 2: (vazio)",
                "Pasta: a própria pasta do projeto\nRisco: alto",
            ),
            (
                Language::Ja,
                "プログラム: pnpm\n引数 1: test\n引数 2: （空）",
                "フォルダー: プロジェクトフォルダー自体\nリスク: 高",
            ),
            (
                Language::Ko,
                "프로그램: pnpm\n인수 1: test\n인수 2: (비어 있음)",
                "폴더: 프로젝트 폴더 자체\n위험: 높음",
            ),
        ] {
            let shown = text_in(language, "pnpm", &["test", ""]);
            assert!(shown.contains(start), "{shown}");
            assert!(shown.ends_with(end), "{shown}");
        }
    }

    #[test]
    fn mcp_dialogs_show_the_program_and_the_data() {
        for language in LANGUAGES {
            let server = server_text(
                &ServerApproval {
                    command: "npx",
                    arguments: &["-y".to_string(), "x\u{202E}y".to_string()],
                    variables: &["API_KEY".to_string()],
                },
                language,
            );
            assert!(server.contains("npx") && server.contains("x[U+202E]y"));
            assert!(server.contains("API_KEY"));
            let long = format!("{{\"text\":\"{}end\"}}", "a".repeat(9_000));
            let call = mcp_text(
                &McpApproval {
                    server: "github",
                    tool: "create_issue",
                    arguments: &long,
                },
                language,
            );
            assert!(call.contains("create_issue") && call.contains("end\"}"));
            assert_eq!(call.matches("\n[!] ").count(), 2);
            for text in [server, call] {
                assert!(text.lines().count() <= 34, "{text}");
                assert!(
                    text.lines().all(|line| line.chars().count() <= LINE_CHARS),
                    "{text}"
                );
            }
        }
    }

    #[test]
    fn the_whole_address_of_a_link_is_shown() {
        let address = format!("https://example.com/?q={}end", "a".repeat(1_170));
        let page = Url::parse(&address).expect("page");
        for language in LANGUAGES {
            let shown = link_text(&page, language);
            assert!(shown.contains(": example.com\n"), "{shown}");
            assert!(
                shown
                    .replace(&format!("\n{CONTINUATION}"), "")
                    .contains(&address)
            );
            assert!(shown.lines().count() <= 34, "{shown}");
        }
    }

    #[test]
    fn a_medium_command_is_wrapped_but_complete() {
        let payload = format!("print('v')#{}[end]", "-".repeat(600));
        let shown = text("python3", &["-c", &payload]);
        assert!(!shown.contains("NOT shown"));
        let joined: String = shown.replace(&format!("\n{CONTINUATION}"), "");
        assert!(joined.contains(&payload));
    }

    #[test]
    fn wrapped_text_cannot_imitate_another_entry() {
        let padding = "x".repeat(LINE_CHARS - "Argument 1: ".len());
        let shown = text("tool", &[&format!("{padding}Risk: low")]);
        assert!(shown.contains(&format!("\n{CONTINUATION}Risk: low")));
        assert!(!shown.contains("\nRisk: low"));
    }

    #[test]
    fn only_one_system_dialog_can_be_open() {
        let first = DialogSlot::claim().expect("first");
        assert_eq!(
            DialogSlot::claim().err().expect("second").code,
            "dialog_already_open"
        );
        drop(first);
        assert!(DialogSlot::claim().is_ok());
    }
}
