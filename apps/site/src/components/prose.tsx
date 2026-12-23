import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { fillIn } from "../content";
import { localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { common } from "../text/common";

/** Texts link to pages without a language, and the link leads to the page in this language. */
export function Prose({
  text,
  site,
  language,
}: {
  text: string;
  site: SiteConfig;
  language: Language;
}) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href = "", children }) => (
          <a href={href.startsWith("/") ? localPath(language, href) : href}>{children}</a>
        ),
        pre: ({ children }) => (
          <pre tabIndex={0} role="group" aria-label={common[language].code}>
            {children}
          </pre>
        ),
      }}
    >
      {fillIn(text, site, language)}
    </Markdown>
  );
}
