//! Name-based policy for proposed commands: which programs are refused outright and which risk label
//! the approval screen shows. The label only informs the user. It is not a sandbox, so anything that
//! is not recognisably read-only stays `medium` or `high`.

const SHELL_PROGRAMS: &[&str] = &[
    "ash",
    "bash",
    "busybox",
    "cmd",
    "command",
    "csh",
    "cscript",
    "dash",
    "elvish",
    "fish",
    "ksh",
    "mksh",
    "mshta",
    "nu",
    "oksh",
    "powershell",
    "powershell_ise",
    "pwsh",
    "rbash",
    "regsvr32",
    "rundll32",
    "sh",
    "tcsh",
    "toybox",
    "wscript",
    "wsl",
    "xonsh",
    "yash",
    "zsh",
];

/// Programs that exist to start another program named in their arguments.
const LAUNCHER_PROGRAMS: &[&str] = &[
    "chroot", "conhost", "doas", "entr", "env", "find", "firejail", "flock", "forfiles", "ionice",
    "nice", "nohup", "nsenter", "parallel", "pkexec", "runas", "runuser", "script", "setsid",
    "stdbuf", "strace", "su", "sudo", "time", "timeout", "unshare", "watch", "xargs",
];

const HIGH_RISK_PROGRAMS: &[&str] = &[
    "at",
    "attrib",
    "awk",
    "aws",
    "az",
    "bitsadmin",
    "bunx",
    "certutil",
    "chmod",
    "chown",
    "cipher",
    "crontab",
    "curl",
    "dd",
    "del",
    "diskpart",
    "docker",
    "erase",
    "fdisk",
    "format",
    "ftp",
    "gawk",
    "gcloud",
    "gh",
    "helm",
    "icacls",
    "kill",
    "killall",
    "kubectl",
    "launchctl",
    "mawk",
    "mkfs",
    "msiexec",
    "nc",
    "ncat",
    "net",
    "netsh",
    "npx",
    "osascript",
    "pipx",
    "pkill",
    "pnpx",
    "podman",
    "rd",
    "reboot",
    "reg",
    "rm",
    "rmdir",
    "rsync",
    "sc",
    "schtasks",
    "scp",
    "service",
    "sftp",
    "shred",
    "shutdown",
    "socat",
    "ssh",
    "systemctl",
    "takeown",
    "taskkill",
    "telnet",
    "terraform",
    "truncate",
    "unlink",
    "uvx",
    "wget",
];

const PACKAGE_MANAGERS: &[&str] = &[
    "apt", "apt-get", "brew", "bun", "cargo", "choco", "composer", "dnf", "dotnet", "gem", "go",
    "npm", "pacman", "pip", "pnpm", "poetry", "scoop", "uv", "winget", "yarn", "yum",
];

/// Subcommands that download, install, remove, publish, or run code fetched from a registry.
const PACKAGE_CHANGE_WORDS: &[&str] = &[
    "add",
    "ci",
    "dlx",
    "i",
    "install",
    "link",
    "login",
    "publish",
    "remove",
    "rm",
    "sync",
    "un",
    "uninstall",
    "update",
    "upgrade",
    "x",
];

/// Interpreters with the short and long flags that execute code given on the command line.
const INTERPRETERS: &[(&str, &str, &[&str])] = &[
    (
        "node",
        "ep",
        &[
            "--eval",
            "--print",
            "--import",
            "--loader",
            "--experimental-loader",
        ],
    ),
    ("deno", "", &["eval"]),
    ("bun", "ep", &["--eval", "--print"]),
    ("python", "c", &[]),
    ("py", "c", &[]),
    ("pypy", "c", &[]),
    ("ruby", "e", &[]),
    ("perl", "eE", &[]),
    ("php", "rBRE", &["--run"]),
    ("lua", "e", &[]),
    ("luajit", "e", &[]),
    ("r", "e", &[]),
    ("rscript", "e", &[]),
    ("groovy", "e", &[]),
    ("julia", "eE", &["--eval", "--print"]),
    ("tclsh", "", &[]),
    ("erl", "", &["-eval"]),
    ("elixir", "e", &["--eval"]),
];

const READ_ONLY_GIT_SUBCOMMANDS: &[&str] = &["status", "diff", "log", "show"];

/// Flags that keep a read-only Git subcommand read-only. Unknown flags (`--output=<file>`,
/// `--ext-diff`, and their abbreviations) drop the command to `medium`.
const READ_ONLY_GIT_FLAGS: &[&str] = &[
    "--",
    "--abbrev-commit",
    "--all",
    "--ahead-behind",
    "--branch",
    "--cached",
    "--decorate",
    "--first-parent",
    "--graph",
    "--name-only",
    "--name-status",
    "--no-color",
    "--no-decorate",
    "--no-ext-diff",
    "--no-merges",
    "--no-patch",
    "--no-renames",
    "--no-textconv",
    "--numstat",
    "--oneline",
    "--patch",
    "--porcelain",
    "--reverse",
    "--short",
    "--shortstat",
    "--show-stash",
    "--staged",
    "--stat",
    "--summary",
    "-b",
    "-n",
    "-p",
    "-s",
    "-sb",
    "-z",
];

const READ_ONLY_GIT_FLAG_PREFIXES: &[&str] = &[
    "--after=",
    "--author=",
    "--before=",
    "--color=",
    "--date=",
    "--format=",
    "--grep=",
    "--max-count=",
    "--porcelain=",
    "--pretty=",
    "--since=",
    "--unified=",
    "--until=",
    "--untracked-files=",
];

const HIGH_RISK_GIT_SUBCOMMANDS: &[&str] = &[
    "am",
    "bisect",
    "clean",
    "clone",
    "config",
    "credential",
    "daemon",
    "difftool",
    "fetch",
    "filter-branch",
    "mergetool",
    "pull",
    "push",
    "rebase",
    "remote",
    "send-email",
    "submodule",
];

/// Lowercases a program name and drops what Windows ignores when it looks one up.
fn normalized_name(program: &str) -> String {
    let name = program
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(program)
        .trim()
        .to_lowercase();
    let mut name = name.trim_end_matches([' ', '.']);

    for extension in [".exe", ".cmd", ".bat", ".com", ".ps1"] {
        if let Some(stem) = name.strip_suffix(extension) {
            name = stem.trim_end_matches([' ', '.']);
            break;
        }
    }

    name.to_string()
}

/// `python3.12` and `bash-5.2` name the same tool as `python` and `bash`.
fn without_version(name: &str) -> &str {
    let stem = name.trim_end_matches(|character: char| {
        character.is_ascii_digit() || matches!(character, '.' | '-')
    });

    if stem.is_empty() { name } else { stem }
}

pub(crate) fn is_shell_program(program: &str) -> bool {
    let name = normalized_name(program);
    SHELL_PROGRAMS.contains(&name.as_str()) || SHELL_PROGRAMS.contains(&without_version(&name))
}

/// Detects a shell started through a launcher, for example `env bash -c …` or `env -S "sh -c …"`.
pub(crate) fn launches_shell(program: &str, arguments: &[String]) -> bool {
    LAUNCHER_PROGRAMS.contains(&normalized_name(program).as_str())
        && arguments
            .iter()
            .flat_map(|argument| argument.split_whitespace())
            .any(is_shell_program)
}

/// Yields the arguments an interpreter reads itself. Everything after the script name belongs to the
/// script, so `node server.js -p 3000` is not inline code. A plain word that follows a flag may be
/// that flag's value, so scanning continues past it.
fn interpreter_options(arguments: &[String]) -> impl Iterator<Item = &String> {
    let script = arguments.iter().enumerate().position(|(index, argument)| {
        !argument.starts_with('-') && (index == 0 || !arguments[index - 1].starts_with('-'))
    });
    let script_is_subcommand = arguments.first().is_some_and(|first| first == "eval");

    arguments.iter().take(match script {
        Some(index) if !script_is_subcommand => index,
        _ => arguments.len(),
    })
}

fn runs_inline_code(name: &str, arguments: &[String]) -> bool {
    let Some((_, short_flags, long_flags)) = INTERPRETERS
        .iter()
        .find(|(interpreter, _, _)| *interpreter == name || *interpreter == without_version(name))
    else {
        return false;
    };

    interpreter_options(arguments).any(|argument| {
        long_flags
            .iter()
            .any(|flag| argument == flag || argument.starts_with(&format!("{flag}=")))
            || (argument.starts_with('-')
                && !argument.starts_with("--")
                && argument
                    .chars()
                    .skip(1)
                    .take_while(char::is_ascii_alphabetic)
                    .any(|flag| short_flags.contains(flag)))
    })
}

fn changes_packages(name: &str, arguments: &[String]) -> bool {
    let words = || arguments.iter().map(|argument| argument.to_lowercase());
    let is_manager =
        PACKAGE_MANAGERS.contains(&name) || PACKAGE_MANAGERS.contains(&without_version(name));
    let runs_pip_module = matches!(without_version(name), "python" | "py")
        && words().any(|word| matches!(word.as_str(), "pip" | "ensurepip"));

    let runs_registry_code = match name {
        "npm" => words().any(|word| word == "exec"),
        "go" => words().any(|word| word == "get"),
        _ => false,
    };

    runs_registry_code
        || ((is_manager || runs_pip_module)
            && words().any(|word| PACKAGE_CHANGE_WORDS.contains(&word.as_str())))
}

fn classify_git(arguments: &[String]) -> &'static str {
    let Some(subcommand) = arguments.first().map(String::as_str) else {
        return "medium";
    };

    // Options before the subcommand (`-c alias.x=!cmd`, `--exec-path`, `-C`) can redirect Git.
    if subcommand.starts_with('-') {
        return "high";
    }

    let flags = &arguments[1..];
    let has_flag = |names: &[&str]| flags.iter().any(|flag| names.contains(&flag.as_str()));

    if HIGH_RISK_GIT_SUBCOMMANDS.contains(&subcommand)
        || (subcommand == "reset" && has_flag(&["--hard", "--merge", "--keep"]))
    {
        return "high";
    }

    let flags_are_read_only = flags.iter().all(|flag| {
        !flag.starts_with('-')
            || READ_ONLY_GIT_FLAGS.contains(&flag.as_str())
            || READ_ONLY_GIT_FLAG_PREFIXES
                .iter()
                .any(|prefix| flag.starts_with(prefix))
            || flag[1..].bytes().all(|byte| byte.is_ascii_digit())
    });

    if READ_ONLY_GIT_SUBCOMMANDS.contains(&subcommand) && flags_are_read_only {
        "low"
    } else {
        "medium"
    }
}

/// `git status`, `diff`, `log`, or `show` with only read-only flags. `git.rs` hardens these when they
/// run, so the low label stays true in a repository that configures its own programs.
pub(crate) fn is_read_only_git(program: &str, arguments: &[String]) -> bool {
    normalized_name(program) == "git" && classify_git(arguments) == "low"
}

pub(crate) fn classify_risk(program: &str, arguments: &[String]) -> &'static str {
    let name = normalized_name(program);
    let base = name.split('.').next().unwrap_or(&name);

    if HIGH_RISK_PROGRAMS.contains(&base)
        || LAUNCHER_PROGRAMS.contains(&base)
        || changes_packages(&name, arguments)
        || runs_inline_code(&name, arguments)
    {
        return "high";
    }

    // A version query of another tool can still run project code: `rust-toolchain.toml` picks the
    // `cargo` that answers, and `.yarnrc.yml` picks the `yarn`.
    if name == "git" {
        return match arguments {
            [only] if only == "--version" => "low",
            _ => classify_git(arguments),
        };
    }

    "medium"
}

#[cfg(test)]
mod tests {
    use super::*;

    fn arguments(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| value.to_string()).collect()
    }

    fn risk(command: &[&str]) -> &'static str {
        classify_risk(command[0], &arguments(&command[1..]))
    }

    #[test]
    fn recognises_shells_by_any_spelling() {
        for name in [
            "bash",
            "dash",
            "ksh",
            "BusyBox",
            "cmd.exe.",
            "CMD...",
            "pwsh.exe",
            "bash-5.2",
            "wsl",
            "mshta.exe",
        ] {
            assert!(is_shell_program(name), "{name}");
        }
        for name in ["node", "cargo", "bashful", "shellcheck", "python3"] {
            assert!(!is_shell_program(name), "{name}");
        }
    }

    #[test]
    fn detects_shells_started_through_a_launcher() {
        assert!(launches_shell("env", &arguments(&["bash", "-c", "id"])));
        assert!(launches_shell("env", &arguments(&["-S", "/bin/sh -c id"])));
        assert!(launches_shell("xargs", &arguments(&["-I", "{}", "dash"])));
        assert!(!launches_shell(
            "env",
            &arguments(&["CI=1", "pnpm", "test"])
        ));
        assert!(!launches_shell("git", &arguments(&["log", "--", "bash"])));
    }

    #[test]
    fn only_recognisably_read_only_commands_are_low_risk() {
        for command in [
            &["git", "status", "--short"][..],
            &["git", "diff", "--cached", "--", "src/app.ts"],
            &["git", "log", "--oneline", "-20"],
            &["git", "--version"],
        ] {
            assert_eq!(risk(command), "low", "{command:?}");
        }
    }

    #[test]
    fn a_version_query_is_not_low_risk_when_the_project_can_choose_the_program() {
        for command in [
            &["cargo", "--version"][..],
            &["rustc", "-V"],
            &["yarn", "--version"],
            &["pnpm", "--version"],
            &["node", "--version"],
            &["python3", "-V"],
        ] {
            assert_eq!(risk(command), "medium", "{command:?}");
        }
    }

    #[test]
    fn only_read_only_git_commands_are_hardened() {
        for command in [&["git", "status"][..], &["GIT.exe", "diff", "--stat"]] {
            assert!(
                is_read_only_git(command[0], &arguments(&command[1..])),
                "{command:?}"
            );
        }
        for command in [
            &["git", "--version"][..],
            &["git", "commit", "-m", "x"],
            &["git", "log", "--ext-diff"],
            &["cargo", "status"],
        ] {
            assert!(
                !is_read_only_git(command[0], &arguments(&command[1..])),
                "{command:?}"
            );
        }
    }

    #[test]
    fn a_version_flag_does_not_hide_other_work() {
        for command in [
            &["node", "-e", "process.exit()", "--version"][..],
            &["python3", "-c", "import os", "--version"],
            &["python3.12", "-Bc", "import os"],
            &["perl", "-ne", "system('id')"],
            &["deno", "eval", "Deno.exit()"],
            &["git", "-c", "alias.x=!id", "x"],
            &["git", "config", "core.fsmonitor", "id"],
            &["git", "clean", "-fd"],
            &["git", "reset", "--hard"],
            &["env", "CI=1", "pnpm", "test"],
            &["find", ".", "-delete"],
            &["rm.exe", "-rf", "x"],
            &["mkfs.ext4", "/dev/sda"],
            &["npx", "some-package"],
            &["npm", "i"],
            &["pnpm", "dlx", "some-package"],
            &["npm", "exec", "some-package"],
            &["node", "--import", "data:text/javascript,1"],
            &["node", "-r", "./hook.js", "-e", "1"],
            &["pip3", "install", "x"],
            &["python3", "-m", "pip", "install", "x"],
            &["sudo", "--version"],
        ] {
            assert_eq!(risk(command), "high", "{command:?}");
        }
        for command in [
            &["git", "diff", "--output=/home/u/.bashrc", "a", "b"][..],
            &["git", "diff", "--outp=x"],
            &["git", "log", "--ext-diff"],
            &["git", "checkout", "main"],
            &["cargo", "test", "--version"],
            &["pnpm", "test"],
            &["python3", "-m", "pytest"],
            &["pnpm", "exec", "vitest"],
            &["node", "script.js"],
            &["node", "server.js", "-p", "3000"],
        ] {
            assert_eq!(risk(command), "medium", "{command:?}");
        }
    }
}
