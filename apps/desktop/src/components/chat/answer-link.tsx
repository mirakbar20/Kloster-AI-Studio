import { type MouseEvent, type ReactNode, useState } from "react";
import { describeError } from "@/i18n/errors";
import { isWebAddress, openLink } from "@/services/links";
import { errorCode, isDesktopRuntime } from "@/services/tauri";

/** A link that a model wrote. Anything but a web page has nowhere to lead, so it stays a text. */
export function AnswerLink({ href, children }: { href?: string; children?: ReactNode }) {
  const [error, setError] = useState<unknown>(null);

  if (!isWebAddress(href)) {
    return <span title={href || undefined}>{children}</span>;
  }

  const open = async (event: MouseEvent) => {
    if (!isDesktopRuntime()) {
      return;
    }

    event.preventDefault();
    setError(null);

    try {
      await openLink(href);
    } catch (reason) {
      if (errorCode(reason) !== "approval_declined") {
        setError(reason);
      }
    }
  };

  return (
    <>
      <a
        href={href}
        title={href}
        target="_blank"
        rel="noreferrer noopener"
        onClick={(event) => void open(event)}
        onAuxClick={(event) => {
          if (event.button === 1) {
            void open(event);
          }
        }}
        className="text-foreground underline decoration-lime underline-offset-4 hover:text-lime"
      >
        {children}
      </a>
      {error ? (
        <span role="alert" className="ml-2 text-sm text-danger">
          {describeError(error)}
        </span>
      ) : null}
    </>
  );
}
