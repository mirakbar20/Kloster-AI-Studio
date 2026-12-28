//! Opens a link from an answer in the browser of the person. A model can write any address, also one
//! that carries a part of the project away, so the system dialog shows all of it first.

use crate::error::{CommandError, CommandResult};
use url::Url;

/// As much as the dialog can show without leaving anything out.
const MAX_ADDRESS_CHARS: usize = 1_200;

/// Only a page on the web. The name or password in `https://bank.com@other.com` would mislead.
pub(crate) fn web_page(address: &str) -> CommandResult<Url> {
    Url::parse(address)
        .ok()
        .filter(|page| matches!(page.scheme(), "http" | "https"))
        .filter(|page| page.host_str().is_some_and(|host| !host.is_empty()))
        .filter(|page| page.username().is_empty() && page.password().is_none())
        .filter(|page| page.as_str().len() <= MAX_ADDRESS_CHARS)
        .ok_or_else(|| {
            CommandError::new(
                "link_not_allowed",
                "Kloster opens only ordinary web addresses that are not too long.",
            )
        })
}

#[tauri::command]
pub async fn open_link(window: tauri::WebviewWindow, address: String) -> CommandResult<()> {
    let page = web_page(&address)?;
    crate::native_dialog::confirm_link(&window, &page).await?;

    if open_page(page.as_str()) {
        Ok(())
    } else {
        Err(CommandError::new(
            "link_not_opened",
            "The browser did not open.",
        ))
    }
}

#[cfg(windows)]
pub(crate) fn open_page(address: &str) -> bool {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<_>>();
    let (verb, address) = (wide("open"), wide(address));

    // SAFETY: both texts end with a zero and outlive the call; the other pointers may be null.
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            address.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    // Values above 32 mean success.
    result as isize > 32
}

#[cfg(not(windows))]
pub(crate) fn open_page(address: &str) -> bool {
    let program = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };

    match std::process::Command::new(program).arg(address).spawn() {
        Ok(mut child) => {
            std::thread::spawn(move || child.wait());
            true
        }
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_pages_on_the_web() {
        for address in [
            "https://react.dev/learn?tab=1#start",
            "http://localhost:5173/",
            "HTTPS://Example.com",
        ] {
            assert!(web_page(address).is_ok(), "{address}");
        }
    }

    #[test]
    fn refuses_everything_else() {
        let long = format!("https://example.com/{}", "a".repeat(MAX_ADDRESS_CHARS));
        for address in [
            "",
            "src/main.ts",
            "//example.com",
            "https://",
            "file:///C:/Windows/System32/calc.exe",
            "C:\\Windows\\System32\\calc.exe",
            "\\\\server\\share\\tool.exe",
            "javascript:alert(1)",
            "ms-settings:privacy",
            "mailto:someone@example.com",
            "https://bank.com@other.com/",
            "https://name:word@example.com/",
            &long,
        ] {
            assert_eq!(
                web_page(address).expect_err(address).code,
                "link_not_allowed"
            );
        }
    }

    #[test]
    fn a_look_alike_name_is_shown_as_it_really_is() {
        let page = web_page("https://\u{0430}pple.com/").expect("page");
        assert!(page.as_str().starts_with("https://xn--"));
    }
}
