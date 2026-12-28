import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { fillIn } from "../content";
import { localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { common } from "../text/common";
import { titleText } from "./title";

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
        h2: ({ children }) => (
          <h2>{typeof children === "string" ? titleText(children, language) : children}</h2>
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
