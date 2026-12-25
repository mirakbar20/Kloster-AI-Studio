//! Decisions that must come from the person at the computer, not from the web view. The renderer can
//! ask for these dialogs, but only the operating system's own window can answer them.

use crate::error::{CommandError, CommandResult};
use crate::interface_language::{Language, current_language};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::WebviewWindow;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tokio::sync::oneshot;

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

fn approval_text(approval: &CommandApproval<'_>, language: Language) -> String {
    let texts = language.dialog_texts();
    let mut lines = Vec::new();
    push_wrapped(
        &mut lines,
        &format!("{}: {}", texts.program, visible_text(approval.program)),
    );
    for (index, argument) in approval.arguments.iter().enumerate() {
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

    if lines.len() > MAX_COMMAND_LINES {
        let hidden = lines.len() - HEAD_LINES - TAIL_LINES;
        lines.splice(
            HEAD_LINES..HEAD_LINES + hidden,
            [
                String::new(),
                format!("[!] {}", language.lines_not_shown(hidden)),
                format!("[!] {}", texts.read_in_app),
                String::new(),
            ],
        );
    }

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
    let _slot = DialogSlot::claim()?;
    let (sender, receiver) = oneshot::channel();
    let language = current_language();
    let texts = language.dialog_texts();

    window
        .dialog()
        .message(approval_text(&approval, language))
        .title(texts.allow_question)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            texts.allow.to_string(),
            texts.cancel.to_string(),
        ))
        .parent(window)
        .show(move |allowed| {
            let _ = sender.send(allowed);
        });

    if receiver.await.map_err(|_| dialog_closed_error())? {
        Ok(())
    } else {
        Err(CommandError::new(
            "approval_declined",
            "The command was not allowed in the system dialog. Nothing was approved.",
        ))
    }
}

pub(crate) async fn pick_project_folder(window: &WebviewWindow) -> CommandResult<Option<PathBuf>> {
    let _slot = DialogSlot::claim()?;
    let (sender, receiver) = oneshot::channel();

    window
        .dialog()
        .file()
        .set_title(current_language().dialog_texts().choose_folder)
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

    const LANGUAGES: [Language; 6] = [
        Language::En,
        Language::Ru,
        Language::Uz,
        Language::Es,
        Language::Tr,
        Language::Zh,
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
