"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { inputClsFull as inputCls } from "@/components/admin/adminUi";

interface Status {
  available: boolean;
  enabled: boolean;
  backupCodesLeft: number;
}

// The signed-in admin's own opt-in second sign-in step (Settings page).
export function TwoFactorPanel() {
  const { t } = useI18n();
  const f = t.admin.twoFactor;
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [pending, setPending] = useState<{ secret: string; uri: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    const res = await fetch("/api/auth/2fa");
    if (res.ok) setStatus(await res.json());
  }

  useEffect(() => {
    let current = true;
    fetch("/api/auth/2fa")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => current && data && setStatus(data));
    return () => {
      current = false;
    };
  }, []);

  async function send(body: object): Promise<Response> {
    setBusy(true);
    try {
      return await fetch("/api/auth/2fa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } finally {
      setBusy(false);
    }
  }

  async function begin() {
    const res = await send({ action: "begin" });
    if (!res.ok) return toast.error(f.error);
    setPending(await res.json());
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    const res = await send({ action: "confirm", code });
    if (res.status === 429) return toast.error(f.locked);
    if (!res.ok) return toast.error(f.wrong);
    setBackupCodes((await res.json()).backupCodes);
    setPending(null);
    setCode("");
    toast.success(f.enabledToast);
    await reload();
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault();
    const res = await send({ action: "disable", password, code });
    if (res.status === 429) return toast.error(f.locked);
    if (!res.ok) return toast.error(f.wrong);
    setPassword("");
    setCode("");
    setBackupCodes(null);
    toast.success(f.disabledToast);
    await reload();
  }

  if (!status) return null;

  return (
    <section className="mt-8 max-w-md space-y-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
      <h2 className="text-lg font-extrabold text-ink">{f.title}</h2>
      <p className="text-sm text-muted">{f.intro}</p>

      {!status.available && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{f.unavailable}</p>}

      {status.available && !status.enabled && !pending && <Button onClick={begin} disabled={busy}>{f.start}</Button>}

      {pending && (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm text-ink">{f.addKey}</p>
          <p className="text-xs font-semibold text-muted">{f.keyLabel}</p>
          <code dir="ltr" className="block break-all rounded-xl bg-line/40 p-3 text-sm select-all">{pending.secret}</code>
          <a href={pending.uri} className="text-sm font-semibold text-brand underline">{f.openApp}</a>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">{f.codeLabel}</span>
            <input dir="ltr" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} />
          </label>
          <Button type="submit" disabled={busy || !code}>{f.confirm}</Button>
        </form>
      )}

      {backupCodes && (
        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-ink">{f.backupTitle}</h3>
          <p className="text-sm text-muted">{f.backupNote}</p>
          <ul dir="ltr" className="grid grid-cols-2 gap-2 font-mono text-sm">
            {backupCodes.map((c) => (
              <li key={c} className="rounded-lg bg-line/40 px-3 py-1.5 select-all">{c}</li>
            ))}
          </ul>
        </div>
      )}

      {status.enabled && (
        <form onSubmit={disable} className="space-y-3">
          <p className="text-sm font-semibold text-ink">{f.on}</p>
          <p className="text-xs text-muted">{f.backupLeft} {status.backupCodesLeft}</p>
          <p className="text-xs text-muted">{f.disableNote}</p>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">{f.passwordLabel}</span>
            <input type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">{f.codeLabel}</span>
            <input dir="ltr" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} />
          </label>
          <Button type="submit" variant="danger" disabled={busy || !password || !code}>{f.disable}</Button>
        </form>
      )}
    </section>
  );
}
