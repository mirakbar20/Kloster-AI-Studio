import { useQueryClient } from "@tanstack/react-query";
import { FolderOpen, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ConfirmRemove,
  Field,
  FormActions,
  FormError,
  ListState,
} from "@/components/settings/extension-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { extensionKeys, useSkills } from "@/hooks/use-extensions";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import {
  getSkillInstructions,
  importSkills,
  removeSkill,
  saveSkill,
  setSkillEnabled,
  type Skill,
  type SkillImport,
} from "@/services/extensions";
import { isDesktopRuntime } from "@/services/tauri";

function SkillForm({
  skill,
  savedInstructions = "",
  onSaved,
  onCancel,
}: {
  skill?: Skill;
  savedInstructions?: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useT().extensions;
  const [name, setName] = useState(skill?.name ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [instructions, setInstructions] = useState(savedInstructions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await saveSkill({ id: skill?.id, name, description, instructions });
      onSaved();
    } catch (saveError) {
      setError(describeError(saveError));
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-5 rounded-lg border border-line p-4"
      noValidate
    >
      <Field label={t.skillName}>
        {(field) => (
          <Input
            {...field}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="code-review"
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={t.skillDescription} hint={t.skillDescriptionHint}>
        {(field) => (
          <Textarea
            {...field}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </Field>
      <Field label={t.instructions}>
        {(field) => (
          <Textarea
            {...field}
            rows={10}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            className="font-mono text-[0.8125rem] leading-5"
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <FormActions label={t.saveSkill} busy={busy} onCancel={onCancel} />
    </form>
  );
}

function SkillRow({ skill, onChanged }: { skill: Skill; onChanged: () => Promise<void> }) {
  const t = useT().extensions;
  const [instructions, setInstructions] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (actError) {
      setError(describeError(actError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-foreground">
            <span className="break-words">{skill.name}</span>
            {skill.files.length > 0 ? (
              <span className="text-[0.8125rem] font-normal text-ink-subtle">
                {t.files(skill.files.length)}
              </span>
            ) : null}
          </h3>
          <p className="line-clamp-3 break-words text-[0.8125rem] leading-5 text-ink-muted">
            {skill.description}
          </p>
        </div>
        <Switch
          checked={skill.enabled}
          disabled={busy}
          onCheckedChange={(enabled) =>
            void act(() => setSkillEnabled(skill.id, enabled).then(onChanged))
          }
          aria-label={t.turnOn(skill.name)}
        />
      </div>
      <div className="-ml-3 mt-2 flex flex-wrap items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={instructions !== null}
          aria-label={t.editName(skill.name)}
          disabled={busy}
          onClick={() => {
            setRemoving(false);

            if (instructions === null) {
              void act(async () => setInstructions(await getSkillInstructions(skill.id)));
            } else {
              setInstructions(null);
            }
          }}
        >
          {t.edit}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={removing}
          aria-label={t.removeName(skill.name)}
          disabled={busy}
          onClick={() => {
            setInstructions(null);
            setRemoving((current) => !current);
          }}
        >
          {t.remove}
        </Button>
      </div>
      <FormError>{error}</FormError>
      {instructions !== null ? (
        <div className="mt-3">
          <SkillForm
            skill={skill}
            savedInstructions={instructions}
            onCancel={() => setInstructions(null)}
            onSaved={() => {
              setInstructions(null);
              void onChanged();
            }}
          />
        </div>
      ) : null}
      {removing ? (
        <ConfirmRemove
          label={t.removeName(skill.name)}
          question={t.removeSkill}
          busy={busy}
          onConfirm={() => void act(() => removeSkill(skill.id).then(onChanged))}
          onCancel={() => setRemoving(false)}
        />
      ) : null}
    </li>
  );
}

export function SkillSettings() {
  const { common, extensions: t } = useT();
  const queryClient = useQueryClient();
  const skills = useSkills();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SkillImport | null>(null);
  const [imports, setImports] = useState(0);

  if (!isDesktopRuntime()) {
    return <p className="text-sm leading-6 text-ink-muted">{common.desktopOnly}</p>;
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: extensionKeys.skills });

  const handleImport = async () => {
    setBusy(true);
    setError(null);
    setResult(null);

    try {
      setResult(await importSkills());
      await refresh();
      // An open form holds the old text, and saving it would undo the import.
      setImports((count) => count + 1);
    } catch (importError) {
      setError(describeError(importError));
    } finally {
      setBusy(false);
    }
  };

  const report = result
    ? [
        result.added.length > 0 ? t.added(result.added.join(", ")) : null,
        result.replaced.length > 0 ? t.replaced(result.replaced.join(", ")) : null,
        result.added.length + result.replaced.length === 0 ? t.skillsUnchanged : null,
        result.refused.length > 0 ? t.refused(result.refused.join(", ")) : null,
        result.skippedFiles > 0 ? t.skipped(result.skippedFiles) : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-5">
      <p className="max-w-[36rem] text-sm leading-6 text-ink-muted">{t.skillsWhere}</p>
      {creating ? (
        <SkillForm
          onCancel={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void refresh();
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void handleImport()}>
            <FolderOpen aria-hidden="true" />
            {t.addFolder}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setCreating(true);
              setResult(null);
              setError(null);
            }}
          >
            <Plus aria-hidden="true" />
            {t.newSkill}
          </Button>
        </div>
      )}
      <p role="status" className="break-words text-sm leading-6 text-ink-muted empty:hidden">
        {report.join(" ")}
      </p>
      <FormError>{error}</FormError>
      <ListState query={skills} empty={skills.data?.length === 0 ? t.noSkills : null}>
        <ul aria-label={t.skillsTitle} className="divide-y divide-line border-t border-line">
          {skills.data?.map((skill) => (
            <SkillRow key={`${skill.id}:${imports}`} skill={skill} onChanged={refresh} />
          ))}
        </ul>
      </ListState>
    </div>
  );
}
