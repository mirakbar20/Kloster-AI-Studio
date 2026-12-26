import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ConfirmRemove,
  Field,
  FormActions,
  FormError,
  ListState,
} from "@/components/settings/extension-parts";
import { McpServerForm } from "@/components/settings/mcp-server-form";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { extensionKeys, useMcpServers } from "@/hooks/use-extensions";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn } from "@/lib/utils";
import {
  checkMcpServer,
  removeMcpServer,
  saveMcpServer,
  setMcpServerEnabled,
  type McpServer,
} from "@/services/extensions";
import { parseMcpConfig } from "@/services/mcp-config";
import { isDesktopRuntime, toErrorMessage } from "@/services/tauri";
import { useMcpChecks, type McpCheck } from "@/stores/mcp-checks";

function ServerRow({
  server,
  check,
  onCheck,
  onChanged,
}: {
  server: McpServer;
  check: McpCheck | undefined;
  onCheck: (id: string) => Promise<void>;
  onChanged: () => Promise<void>;
}) {
  const t = useT().extensions;
  const [open, setOpen] = useState<"none" | "form" | "tools" | "remove">("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connected = server.checkedAt !== null;
  const checking = check?.busy ?? false;

  const toggle = (part: typeof open) => {
    setOpen((current) => (current === part ? "none" : part));
    setError(null);
  };

  const change = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);

    try {
      await work();
      await onChanged();
    } catch (changeError) {
      setError(describeError(changeError));
    } finally {
      setBusy(false);
    }
  };

  let state = connected ? t.connected(server.tools.length) : t.notChecked;

  if (checking) {
    state = t.connecting;
  }

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-foreground">
            <span className="break-words">{server.name}</span>
            <span
              className={cn(
                "flex items-center gap-1.5 text-[0.8125rem] font-normal",
                connected && !checking ? "text-success" : "text-ink-subtle",
              )}
            >
              {checking ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : null}
              {state}
            </span>
          </h3>
          <p className="mt-1 break-all font-mono text-xs leading-5 text-ink-muted">
            {server.url || [server.command, ...server.arguments].join(" ")}
          </p>
        </div>
        <Switch
          checked={server.enabled}
          disabled={busy || checking}
          onCheckedChange={(enabled) => void change(() => setMcpServerEnabled(server.id, enabled))}
          aria-label={t.turnOn(server.name)}
        />
      </div>

      <div className="-ml-3 mt-2 flex flex-wrap items-center gap-1">
        {server.tools.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open === "tools"}
            aria-label={`${open === "tools" ? t.hideTools : t.showTools}: ${server.name}`}
            onClick={() => toggle("tools")}
          >
            {open === "tools" ? t.hideTools : t.showTools}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          disabled={busy || checking}
          aria-label={t.checkName(server.name)}
          onClick={() => void onCheck(server.id)}
        >
          {t.check}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open === "form"}
          aria-label={t.editName(server.name)}
          disabled={busy || checking}
          onClick={() => toggle("form")}
        >
          {t.edit}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open === "remove"}
          aria-label={t.removeName(server.name)}
          disabled={busy || checking}
          onClick={() => toggle("remove")}
        >
          {t.remove}
        </Button>
      </div>

      {error ? <FormError>{error}</FormError> : null}
      {check?.error ? (
        <div role="alert" className="mt-2 text-[0.8125rem] leading-5 text-danger">
          <p>{check.error.text}</p>
          {check.error.detail !== check.error.text ? (
            <p className="mt-1 whitespace-pre-wrap break-words font-mono text-xs text-ink-muted">
              {check.error.detail}
            </p>
          ) : null}
        </div>
      ) : null}

      {open === "tools" ? (
        <ul className="mt-3 space-y-2 rounded-lg border border-line p-3">
          {server.tools.map((tool) => (
            <li key={tool.name} className="text-[0.8125rem] leading-5">
              <p className="break-all font-mono text-xs leading-5 text-foreground">{tool.name}</p>
              <p className="line-clamp-3 break-words text-ink-muted">{tool.description}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {open === "form" ? (
        <div className="mt-4 rounded-lg border border-line p-4">
          <McpServerForm
            server={server}
            onCancel={() => toggle("form")}
            onSaved={(saved) => {
              setOpen("none");
              void onChanged().then(() => onCheck(saved.id));
            }}
          />
        </div>
      ) : null}

      {open === "remove" ? (
        <ConfirmRemove
          label={t.removeName(server.name)}
          question={t.removeServer}
          busy={busy}
          onConfirm={() => void change(() => removeMcpServer(server.id))}
          onCancel={() => toggle("remove")}
        />
      ) : null}
    </li>
  );
}

function ImportForm({
  onImported,
  onDone,
}: {
  onImported: (server: McpServer) => void;
  onDone: () => void;
}) {
  const t = useT().extensions;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const inputs = parseMcpConfig(text);

    if (!inputs) {
      setError(t.importInvalid);
      return;
    }

    setBusy(true);
    setError(null);
    const problems: string[] = [];

    // One after another, because the system asks about every program.
    for (const input of inputs) {
      try {
        onImported(await saveMcpServer(input));
      } catch (saveError) {
        problems.push(`${input.name}: ${describeError(saveError)}`);
      }
    }

    // The text can hold keys, so it does not stay on the screen.
    setText("");
    setBusy(false);

    if (problems.length > 0) {
      setError(problems.join("\n"));
    } else {
      onDone();
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
      <Field label={t.importTitle} hint={t.importHint}>
        {(field) => (
          <Textarea
            {...field}
            rows={8}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={
              '{\n  "mcpServers": {\n    "github": { "command": "npx", "args": ["-y", "…"] }\n  }\n}'
            }
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-[0.8125rem] leading-5"
          />
        )}
      </Field>
      <div className="whitespace-pre-line empty:hidden">
        <FormError>{error}</FormError>
      </div>
      <FormActions label={t.importAction} busy={busy} onCancel={onDone} />
    </form>
  );
}

export function McpSettings() {
  const { common, extensions: t } = useT();
  const queryClient = useQueryClient();
  const servers = useMcpServers();
  const [adding, setAdding] = useState<"none" | "form" | "import">("none");
  const { checks, setCheck } = useMcpChecks();

  if (!isDesktopRuntime()) {
    return <p className="text-sm leading-6 text-ink-muted">{common.desktopOnly}</p>;
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: extensionKeys.servers });

  const runCheck = async (id: string) => {
    setCheck(id, { busy: true, error: null });
    let error: McpCheck["error"] = null;

    try {
      await checkMcpServer(id);
    } catch (checkError) {
      error = { text: describeError(checkError), detail: toErrorMessage(checkError) };
    }

    await refresh();
    setCheck(id, { busy: false, error });
  };

  const connect = (server: McpServer) => void refresh().then(() => runCheck(server.id));

  return (
    <div className="space-y-5">
      <p className="max-w-[36rem] text-sm leading-6 text-ink-muted">{t.mcpWhere}</p>
      {adding === "none" ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAdding("form")}>
            <Plus aria-hidden="true" />
            {t.addServer}
          </Button>
          <Button variant="ghost" onClick={() => setAdding("import")}>
            {t.importServers}
          </Button>
        </div>
      ) : (
        <div className="rounded-lg border border-line p-4">
          {adding === "form" ? (
            <McpServerForm
              onCancel={() => setAdding("none")}
              onSaved={(server) => {
                setAdding("none");
                connect(server);
              }}
            />
          ) : (
            <ImportForm onImported={connect} onDone={() => setAdding("none")} />
          )}
        </div>
      )}
      <ListState query={servers} empty={servers.data?.length === 0 ? t.noServers : null}>
        <ul aria-label={t.mcpTitle} className="divide-y divide-line border-t border-line">
          {servers.data?.map((server) => (
            <ServerRow
              key={server.id}
              server={server}
              check={checks[server.id]}
              onCheck={runCheck}
              onChanged={refresh}
            />
          ))}
        </ul>
      </ListState>
    </div>
  );
}
