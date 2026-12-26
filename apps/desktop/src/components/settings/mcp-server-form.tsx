import { Plus, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Field, FormActions, FormError } from "@/components/settings/extension-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { saveMcpServer, type McpServer } from "@/services/extensions";

interface SecretRow {
  key: number;
  name: string;
  value: string;
  saved: boolean;
}

interface McpServerFormProps {
  server?: McpServer;
  onSaved: (server: McpServer) => void;
  onCancel: () => void;
}

export function McpServerForm({ server, onSaved, onCancel }: McpServerFormProps) {
  const t = useT().extensions;
  const secretsId = useId();
  const nextKey = useRef(server?.secretNames.length ?? 0);
  const [kind, setKind] = useState<"program" | "address">(server?.url ? "address" : "program");
  const [name, setName] = useState(server?.name ?? "");
  const [command, setCommand] = useState(server?.command ?? "");
  const [args, setArgs] = useState(server?.arguments.join("\n") ?? "");
  const [url, setUrl] = useState(server?.url ?? "");
  const [secrets, setSecrets] = useState<SecretRow[]>(
    server?.secretNames.map((secret, key) => ({ key, name: secret, value: "", saved: true })) ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const program = kind === "program";
  // The host keeps a saved value only for the place it was typed for.
  const samePlace =
    server !== undefined &&
    (program ? !server.url && command.trim() === server.command : url.trim() === server.url);

  const changeSecret = (key: number, change: Partial<SecretRow>) =>
    setSecrets((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const saved = await saveMcpServer({
        id: server?.id,
        name,
        command: program ? command : "",
        arguments: program
          ? args
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean)
          : [],
        url: program ? "" : url,
        secrets: secrets
          .filter((row) => row.name.trim() || row.value)
          .map((row) => ({
            name: row.name.trim(),
            value: row.saved && !row.value ? null : row.value,
          })),
      });
      onSaved(saved);
    } catch (saveError) {
      setError(describeError(saveError));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5" noValidate>
      <Field label={t.name}>
        {(field) => (
          <Input
            {...field}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="github"
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </Field>

      <div>
        <p className="mb-2 text-sm font-medium text-foreground">{t.kind}</p>
        <SegmentedControl
          ariaLabel={t.kind}
          value={kind}
          onChange={setKind}
          options={[
            { value: "program", label: t.program },
            { value: "address", label: t.address },
          ]}
        />
      </div>

      {program ? (
        <>
          <Field label={t.programField}>
            {(field) => (
              <Input
                {...field}
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                placeholder="npx"
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-[0.8125rem]"
              />
            )}
          </Field>
          <Field label={t.argumentsField} hint={t.argumentsHint}>
            {(field) => (
              <Textarea
                {...field}
                rows={3}
                value={args}
                onChange={(event) => setArgs(event.target.value)}
                placeholder={"-y\n@modelcontextprotocol/server-github"}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-[0.8125rem]"
              />
            )}
          </Field>
        </>
      ) : (
        <Field label={t.addressField}>
          {(field) => (
            <Input
              {...field}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/mcp"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-[0.8125rem]"
            />
          )}
        </Field>
      )}

      <div
        role="group"
        aria-labelledby={`${secretsId}-title`}
        aria-describedby={`${secretsId}-hint`}
      >
        <p id={`${secretsId}-title`} className="text-sm font-medium text-foreground">
          {program ? t.variables : t.headers}
        </p>
        <p id={`${secretsId}-hint`} className="text-[0.8125rem] leading-5 text-ink-muted">
          {program ? t.variablesHint : t.headersHint}
        </p>
        {secrets.map((row) => (
          <div key={row.key} className="mt-2 flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <Input
                aria-label={t.valueName}
                placeholder={t.valueName}
                value={row.name}
                onChange={(event) =>
                  changeSecret(row.key, { name: event.target.value, saved: false })
                }
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-[0.8125rem]"
              />
              <Input
                type="password"
                aria-label={row.name ? `${t.value}: ${row.name}` : t.value}
                placeholder={row.saved ? (samePlace ? t.keepValue : t.enterAgain) : t.value}
                value={row.value}
                onChange={(event) => changeSecret(row.key, { value: event.target.value })}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={row.name ? `${t.removeValue}: ${row.name}` : t.removeValue}
              onClick={() => setSecrets((rows) => rows.filter((other) => other.key !== row.key))}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 mt-2"
          onClick={() =>
            setSecrets((rows) => [
              ...rows,
              { key: nextKey.current++, name: "", value: "", saved: false },
            ])
          }
        >
          <Plus aria-hidden="true" />
          {t.addValue}
        </Button>
      </div>

      <p className="max-w-[36rem] text-[0.8125rem] leading-5 text-ink-muted">
        {program ? t.programNote : t.addressNote}
      </p>
      <FormError>{error}</FormError>
      <FormActions label={t.saveServer} busy={busy} onCancel={onCancel} />
    </form>
  );
}
