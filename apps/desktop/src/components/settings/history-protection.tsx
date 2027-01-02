import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import {
  getHistoryProtection,
  saveRecoveryFile,
  type HistoryProtection as Protection,
} from "@/services/history";

export function HistoryProtection() {
  const t = useT().history;
  const [protection, setProtection] = useState<Protection | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getHistoryProtection().then(setProtection, (reason: unknown) => setError(reason));
  }, []);

  const save = async () => {
    setError(null);
    setSaved(false);
    try {
      setSaved(await saveRecoveryFile());
    } catch (reason) {
      setError(reason);
    }
  };

  return (
    <div className="max-w-[36rem] text-sm leading-6 text-ink-muted">
      {protection === "encrypted" ? (
        <>
          <p>{t.encrypted}</p>
          <p className="mt-3 font-medium text-foreground">{t.recovery}</p>
          <p>{t.recoveryDetail}</p>
          <Button className="mt-3" onClick={() => void save()}>
            {t.save}
          </Button>
        </>
      ) : protection ? (
        <p className="text-warning">{t[protection]}</p>
      ) : null}
      <p role="status" className="mt-3 empty:hidden">
        {saved ? t.saved : null}
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-danger">
          {describeError(error)}
        </p>
      ) : null}
    </div>
  );
}
