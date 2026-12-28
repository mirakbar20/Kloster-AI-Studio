//! Reads one public page for a task, after the person allowed its address. A model can write any
//! address, so nothing inside the computer or its network is reachable, a page cannot lead on to
//! another site by itself, and neither sign-ins nor cookies go along.

use crate::error::{CommandError, CommandResult};
use futures_util::StreamExt;
use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::header::{ACCEPT, CONTENT_TYPE, LOCATION};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use url::{Host, Url};

const MAX_PAGE_BYTES: usize = 2 * 1024 * 1024;
const MAX_REDIRECTS: usize = 5;
/// One part of a page. It has to fit into one message to the model.
const PART_CHARS: usize = 10_000;

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum PageError {
    Cancelled,
    Failed(String),
}

fn failed(message: impl Into<String>) -> PageError {
    PageError::Failed(message.into())
}

pub(crate) type PageReader = fn(&str, usize, Duration, &AtomicBool) -> Result<String, PageError>;

fn is_public_v4(address: Ipv4Addr) -> bool {
    let [a, b, c, _] = address.octets();
    !(address.is_private()
        || address.is_loopback()
        || address.is_link_local()
        || address.is_broadcast()
        || address.is_documentation()
        || a == 0
        || a >= 224
        || (a == 100 && (64..128).contains(&b))
        || (a == 192 && b == 0 && c == 0)
        || (a == 198 && (18..20).contains(&b)))
}

fn is_public_v6(address: Ipv6Addr) -> bool {
    if let Some(inside) = address.to_ipv4_mapped() {
        return is_public_v4(inside);
    }
    let parts = address.segments();
    let embedded = |high: u16, low: u16| {
        let ([a, b], [c, d]) = (high.to_be_bytes(), low.to_be_bytes());
        is_public_v4(Ipv4Addr::new(a, b, c, d))
    };
    match parts {
        // Networks without IPv4 reach it through these addresses.
        [0x64, 0xff9b, 0, 0, 0, 0, high, low] => embedded(high, low),
        [0x2002, high, low, ..] => embedded(high, low),
        // Teredo and the addresses of examples.
        [0x2001, 0 | 0xdb8, ..] => false,
        [first, ..] => first & 0xe000 == 0x2000,
    }
}

fn is_public(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(address) => is_public_v4(address),
        IpAddr::V6(address) => is_public_v6(address),
    }
}

/// The address that the person will see, or why it cannot be read.
pub(crate) fn public_page(address: &str) -> CommandResult<Url> {
    let mut page = crate::links::web_page(address.trim())?;
    let public = match page.host() {
        Some(Host::Domain(name)) => name.trim_end_matches('.').contains('.'),
        Some(Host::Ipv4(address)) => is_public_v4(address),
        Some(Host::Ipv6(address)) => is_public_v6(address),
        None => false,
    };
    if page.scheme() != "https" || !public {
        return Err(CommandError::new(
            "web_page_not_allowed",
            "Only public pages with an https address can be read.",
        ));
    }
    page.set_fragment(None);
    Ok(page)
}

/// Looks a name up and keeps only addresses on the public internet. The connection goes to exactly
/// these, so a name cannot point somewhere else a moment later.
struct PublicNames;

impl Resolve for PublicNames {
    fn resolve(&self, name: Name) -> Resolving {
        Box::pin(async move {
            let found = tokio::net::lookup_host((name.as_str(), 0)).await?;
            let public = found
                .filter(|address| is_public(address.ip()))
                .collect::<Vec<SocketAddr>>();
            if public.is_empty() {
                return Err("the name has no public address".into());
            }
            Ok(Box::new(public.into_iter()) as Addrs)
        })
    }
}

fn site(page: &Url) -> &str {
    let host = page.host_str().unwrap_or_default();
    host.strip_prefix("www.").unwrap_or(host)
}

async fn fetch(
    http: &reqwest::Client,
    mut page: Url,
    allowed: fn(&str) -> CommandResult<Url>,
) -> Result<String, PageError> {
    for _ in 0..=MAX_REDIRECTS {
        let answer = http
            .get(page.clone())
            .header(ACCEPT, "text/html, text/*;q=0.9, application/json;q=0.8")
            .send()
            .await
            .map_err(|_| failed("The site could not be reached."))?;
        let status = answer.status();

        if status.is_redirection() {
            let next = answer
                .headers()
                .get(LOCATION)
                .and_then(|value| value.to_str().ok())
                .and_then(|value| page.join(value).ok())
                .ok_or_else(|| failed("The site leads to an address that is not valid."))?;
            if site(&next) != site(&page) {
                return Err(failed(format!(
                    "The page leads to another site: {next} Propose reading that address if it is needed."
                )));
            }
            page = allowed(next.as_str()).map_err(|error| failed(error.message))?;
            continue;
        }
        if !status.is_success() {
            return Err(failed(format!("The site answered with status {status}.")));
        }
        return read_body(answer).await;
    }

    Err(failed(
        "The site leads from one address to another without an end.",
    ))
}

async fn read_body(answer: reqwest::Response) -> Result<String, PageError> {
    let kind = answer
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("text/html")
        .to_ascii_lowercase();
    let media = kind
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_string();
    let html = matches!(media.as_str(), "text/html" | "application/xhtml+xml");
    if !html && !media.starts_with("text/") && !media.ends_with("json") && !media.ends_with("xml") {
        return Err(failed(format!(
            "The address has no text but a file of the type {media}."
        )));
    }

    let mut bytes = Vec::new();
    let mut stream = answer.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| failed("The site stopped before the page was complete."))?;
        let room = MAX_PAGE_BYTES - bytes.len();
        bytes.extend_from_slice(&chunk[..chunk.len().min(room)]);
        if bytes.len() == MAX_PAGE_BYTES {
            break;
        }
    }

    let start = String::from_utf8_lossy(&bytes[..bytes.len().min(1_024)]).to_ascii_lowercase();
    let label = [kind.as_str(), if html { start.as_str() } else { "" }]
        .iter()
        .find_map(|text| text.split_once("charset="))
        .map(|(_, rest)| {
            rest.trim_start_matches(['"', '\''])
                .split(|letter: char| !letter.is_ascii_alphanumeric() && !"-_".contains(letter))
                .next()
                .unwrap_or_default()
                .to_string()
        });
    let encoding = label
        .and_then(|label| encoding_rs::Encoding::for_label(label.as_bytes()))
        .unwrap_or(encoding_rs::UTF_8);
    let text = encoding.decode(&bytes).0;

    Ok(if html {
        html_to_text(&text)
    } else {
        text.into_owned()
    })
}

/// The part of the page that starts at a character, with a note on how to read on.
fn part(text: &str, start: usize) -> Result<String, PageError> {
    let total = text.chars().count();
    if total == 0 {
        return Err(failed(
            "The page has no text. It may be made by scripts, which are not run here.",
        ));
    }
    if start >= total {
        return Err(failed(format!("The page has only {total} characters.")));
    }

    let mut part = text
        .chars()
        .skip(start)
        .take(PART_CHARS)
        .collect::<String>();
    let end = start + part.chars().count();
    if end < total {
        part.push_str(&format!(
            "\n[Characters {start} to {end} of {total}. Read on with \"start\": {end}.]"
        ));
    }
    Ok(part)
}

pub(crate) fn read(
    address: &str,
    start: usize,
    timeout: Duration,
    cancel: &AtomicBool,
) -> Result<String, PageError> {
    let page = public_page(address).map_err(|error| failed(error.message))?;
    let http = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .dns_resolver(Arc::new(PublicNames))
        // A proxy would look the name up itself, past the check above.
        .no_proxy()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .user_agent(concat!("KlosterAIStudio/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| failed("Could not start the connection."))?;
    let stopped = async {
        while !cancel.load(Ordering::SeqCst) {
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    };

    let text = tauri::async_runtime::block_on(async {
        tokio::select! {
            () = stopped => Err(PageError::Cancelled),
            text = tokio::time::timeout(timeout, fetch(&http, page, public_page)) => {
                text.unwrap_or_else(|_| Err(failed("The site did not answer in time.")))
            }
        }
    })?;
    part(&text, start)
}

/// Elements whose content is not text for a reader.
const HIDDEN: [&str; 8] = [
    "head", "script", "style", "noscript", "svg", "template", "iframe", "select",
];
const BLOCKS: [&str; 28] = [
    "address",
    "article",
    "aside",
    "blockquote",
    "br",
    "dd",
    "div",
    "dl",
    "dt",
    "figcaption",
    "figure",
    "footer",
    "form",
    "header",
    "hr",
    "main",
    "nav",
    "ol",
    "p",
    "pre",
    "section",
    "table",
    "tbody",
    "thead",
    "tr",
    "ul",
    "details",
    "summary",
];

fn entity(name: &str) -> Option<char> {
    if let Some(number) = name.strip_prefix('#') {
        let code = match number.strip_prefix(['x', 'X']) {
            Some(hex) => u32::from_str_radix(hex, 16).ok()?,
            None => number.parse().ok()?,
        };
        return char::from_u32(code).filter(|letter| !letter.is_control() || *letter == '\n');
    }
    Some(match name {
        "amp" => '&',
        "lt" => '<',
        "gt" => '>',
        "quot" => '"',
        "apos" => '\'',
        "nbsp" => ' ',
        "ndash" => '–',
        "mdash" => '—',
        "hellip" => '…',
        "laquo" => '«',
        "raquo" => '»',
        "lsquo" => '‘',
        "rsquo" => '’',
        "ldquo" => '“',
        "rdquo" => '”',
        "copy" => '©',
        "middot" => '·',
        "bull" => '•',
        "rarr" => '→',
        "times" => '×',
        _ => return None,
    })
}

fn decode_entities(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find('&') {
        output.push_str(&rest[..at]);
        rest = &rest[at..];
        let found = rest[1..]
            .find(';')
            .filter(|end| *end <= 10)
            .and_then(|end| Some((entity(&rest[1..=end])?, end + 2)));
        let (letter, length) = found.unwrap_or(('&', 1));
        output.push(letter);
        rest = &rest[length..];
    }
    output.push_str(rest);
    output
}

#[derive(Default)]
struct Page {
    text: String,
    pre: usize,
}

impl Page {
    fn words(&mut self, raw: &str) {
        let text = decode_entities(raw);
        if self.pre > 0 {
            self.text.push_str(&text);
            return;
        }
        for letter in text.chars() {
            if !letter.is_whitespace() {
                self.text.push(letter);
            } else if !self.text.is_empty() && !self.text.ends_with([' ', '\n']) {
                self.text.push(' ');
            }
        }
    }

    fn lines(&mut self, count: usize) {
        let kept = self.text.trim_end_matches(' ').len();
        self.text.truncate(kept);
        if kept == 0 {
            return;
        }
        let there = self.text.len() - self.text.trim_end_matches('\n').len();
        self.text
            .push_str(&"\n".repeat(count.saturating_sub(there)));
    }

    fn tag(&mut self, name: &str, closing: bool) {
        match name {
            "pre" => {
                self.lines(1);
                self.pre = if closing {
                    self.pre.saturating_sub(1)
                } else {
                    self.pre + 1
                };
            }
            "li" if !closing => {
                self.lines(1);
                self.text.push_str("- ");
            }
            "td" | "th" if closing => self.text.push_str(" | "),
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => {
                self.lines(2);
                if !closing {
                    self.text
                        .push_str(&"#".repeat(usize::from(name.as_bytes()[1] - b'0')));
                    self.text.push(' ');
                }
            }
            "p" => self.lines(2),
            _ if BLOCKS.contains(&name) => self.lines(1),
            _ => {}
        }
    }
}

/// Where a tag ends. A `>` inside a quoted value does not count.
fn tag_end(html: &str) -> Option<usize> {
    let mut quote = None;
    for (at, byte) in html.bytes().enumerate() {
        match (quote, byte) {
            (Some(open), _) if open == byte => quote = None,
            (None, b'"' | b'\'') => quote = Some(byte),
            (None, b'>') => return Some(at),
            _ => {}
        }
    }
    None
}

/// The readable text of a page. It needs to be good enough to read, not to rebuild the page.
fn html_to_text(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let mut page = Page::default();
    if let Some(title) = lower.find("<title").and_then(|at| {
        let start = at + tag_end(&lower[at..])? + 1;
        Some(&html[start..start + lower[start..].find("</title")?])
    }) {
        page.words(title.trim());
        page.lines(2);
    }

    let mut at = 0;
    while let Some(next) = lower[at..].find('<') {
        page.words(&html[at..at + next]);
        at += next;
        let tag = &lower[at..];
        if tag.starts_with("<!--") {
            at += tag.find("-->").map_or(tag.len(), |end| end + 3);
            continue;
        }
        let closing = tag.starts_with("</");
        let name = tag[if closing { 2 } else { 1 }..]
            .split(|letter: char| !letter.is_ascii_alphanumeric())
            .next()
            .unwrap_or_default();
        if name.is_empty() && !tag.starts_with("<!") && !tag.starts_with("<?") {
            // A sign in the text and not a tag.
            page.words("<");
            at += 1;
            continue;
        }
        let Some(end) = tag_end(tag) else {
            break;
        };
        at += end + 1;
        if !closing && HIDDEN.contains(&name) {
            match lower[at..].find(&format!("</{name}")) {
                Some(close) => at += close,
                // The end of `head` may be left out.
                None if name == "head" => {}
                None => at = lower.len(),
            }
            continue;
        }
        page.tag(name, closing);
    }
    if at < html.len() && !lower[at..].starts_with('<') {
        page.words(&html[at..]);
    }
    page.text.trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[test]
    fn only_public_https_pages_are_allowed() {
        let allowed = |address: &str| public_page(address).map(String::from).ok();
        assert_eq!(
            allowed(" https://Example.com/a?b=c#part ").as_deref(),
            Some("https://example.com/a?b=c")
        );
        for address in [
            "http://example.com/",
            "file:///C:/Windows/win.ini",
            "https://user:pass@example.com/",
            "https://localhost/",
            "https://router/",
            "https://127.0.0.1/",
            "https://2130706433/",
            "https://0x7f.1/",
            "https://10.0.0.1/",
            "https://192.168.1.1/",
            "https://169.254.169.254/latest/meta-data",
            "https://100.64.0.1/",
            "https://[::1]/",
            "https://[::ffff:127.0.0.1]/",
            "https://[64:ff9b::7f00:1]/",
            "https://[2002:7f00:1::]/",
            "https://[fd00::1]/",
            "https://[fe80::1]/",
            "nonsense",
        ] {
            assert_eq!(allowed(address), None, "{address}");
        }
        assert!(allowed("https://1.1.1.1/").is_some());
        assert!(allowed("https://[2606:4700::1111]/").is_some());
    }

    #[test]
    fn a_name_that_points_into_the_computer_is_not_reached() {
        let found =
            tauri::async_runtime::block_on(PublicNames.resolve("localhost".parse().expect("name")));
        assert!(found.is_err());
    }

    #[test]
    fn a_stop_ends_the_wait() {
        assert_eq!(
            read(
                "https://example.invalid/",
                0,
                Duration::from_secs(5),
                &AtomicBool::new(true)
            ),
            Err(PageError::Cancelled)
        );
    }

    #[test]
    #[ignore = "reads a real page over the network"]
    fn a_real_page_is_read() {
        let read =
            |address: &str| read(address, 0, Duration::from_secs(20), &AtomicBool::new(false));
        let text = read("https://example.com/").expect("page");
        assert!(text.starts_with("Example Domain"), "{text}");
        // A public name that points to 127.0.0.1.
        assert!(read("https://localtest.me/").is_err());
    }

    #[test]
    fn a_page_becomes_text() {
        let html = r#"<!doctype html><html><head><title>Docs &amp; more</title>
            <style>p{color:red}</style></head><body><!-- <p>secret</p> -->
            <script>if (a < b) { document.write("<p>no</p>") }</script>
            <h2 title="a > b">Install</h2><p>Run   <b>this</b>&nbsp;first: 1 < 2 &#8212; ok&#x21;</p>
            <pre>npm i
  two</pre><ul><li>One</li><li>Two</li></ul>
            <table><tr><td>A</td><td>B</td></tr></table>&unknown; end</body></html>"#;
        assert_eq!(
            html_to_text(html),
            "Docs & more\n\n## Install\n\nRun this first: 1 < 2 — ok!\n\nnpm i\n  two\n- One\n- Two\nA | B |\n&unknown; end"
        );
        for broken in [
            "",
            "<",
            "a <b",
            "<p",
            "<script>x",
            "<title>",
            "&",
            "Привет <b>&#x",
            "</",
        ] {
            html_to_text(broken);
        }
        assert_eq!(html_to_text("<head><p>Text"), "Text");
    }

    #[test]
    fn a_long_page_is_read_in_parts() {
        let text = "я".repeat(PART_CHARS + 5);
        let first = part(&text, 0).expect("first");
        assert!(first.ends_with("Read on with \"start\": 10000.]"));
        assert_eq!(part(&text, PART_CHARS).expect("rest"), "яяяяя");
        assert!(part(&text, PART_CHARS + 5).is_err());
        assert!(part("", 0).is_err());
    }

    /// Answers every request with the same bytes and gives the address of the server.
    async fn serve(answer: Vec<u8>) -> Url {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let address = listener.local_addr().expect("address");
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let _ = stream.read(&mut [0; 4_096]).await;
                let _ = stream.write_all(&answer).await;
            }
        });
        Url::parse(&format!("http://{address}/")).expect("url")
    }

    async fn get(head: &str, body: &[u8]) -> Result<String, PageError> {
        let mut answer = format!("HTTP/1.1 {head}\r\nConnection: close\r\n\r\n").into_bytes();
        answer.extend_from_slice(body);
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .expect("client");
        fetch(&http, serve(answer).await, |address| {
            Ok(Url::parse(address).expect("url"))
        })
        .await
    }

    #[tokio::test]
    async fn reads_text_in_its_own_encoding_and_nothing_else() {
        let russian = b"<meta charset=\"windows-1251\"><p>\xcf\xf0\xe8\xe2\xe5\xf2</p>";
        assert_eq!(
            get("200 OK\r\nContent-Type: text/html", russian).await,
            Ok("Привет".to_string())
        );
        assert_eq!(
            get(
                "200 OK\r\nContent-Type: application/json",
                b"{\"a\":\"<b>\"}"
            )
            .await,
            Ok("{\"a\":\"<b>\"}".to_string())
        );
        assert!(
            get("200 OK\r\nContent-Type: image/png", b"x")
                .await
                .is_err()
        );
        assert_eq!(
            get("404 Not Found", b"").await,
            Err(failed("The site answered with status 404 Not Found."))
        );
        let large = vec![b'a'; MAX_PAGE_BYTES + 10];
        assert_eq!(
            get("200 OK\r\nContent-Type: text/plain", &large)
                .await
                .map(|text| text.len()),
            Ok(MAX_PAGE_BYTES)
        );
    }

    #[tokio::test]
    async fn a_page_cannot_lead_to_another_site_or_in_a_circle() {
        let Err(PageError::Failed(away)) =
            get("302 Found\r\nLocation: https://other.example/x", b"").await
        else {
            panic!("the other site was read");
        };
        assert!(away.contains("https://other.example/x"));
        assert!(get("302 Found\r\nLocation: /again", b"").await.is_err());
    }
}
