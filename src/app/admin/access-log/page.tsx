"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { BUSINESS_TZ } from "@/lib/schedule";
import type { PatientAccessEntry } from "@/lib/patientAccessLog";

const PERIODS = [7, 30, 90, 400];

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: BUSINESS_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

// Read-only list of who touched patient folders (no contents are ever stored).
export default function AccessLogPage() {
  const toast = useToast();
  const { t } = useI18n();
  const [entries, setEntries] = useState<PatientAccessEntry[] | null>(null);
  const [days, setDays] = useState(30);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    fetch(`/api/patient-access?days=${days}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((data) => current && setEntries(data.entries ?? []))
      .catch(() => {
        if (!current) return;
        toast.error(t.admin.accessLog.loadError);
        setEntries((prev) => prev ?? []);
      });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, refresh]);

  const a = t.admin.accessLog;
  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{a.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{a.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-ink/70">
            {a.period}
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="h-10 rounded-xl border border-line bg-white px-2 text-sm"
            >
              {PERIODS.map((d) => (
                <option key={d} value={d}>
                  {d} {a.days}
                </option>
              ))}
            </select>
          </label>
          <Button variant="subtle" onClick={() => setRefresh((n) => n + 1)}>
            {a.refresh}
          </Button>
        </div>
      </div>

      <section className="mt-6 overflow-x-auto rounded-2xl border border-line bg-white p-2 shadow-sm">
        {entries === null ? (
          <p className="p-4 text-muted">{t.admin.loading}</p>
        ) : entries.length === 0 ? (
          <p className="m-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{a.empty}</p>
        ) : (
          <table className="w-full text-start text-sm" dir="ltr">
            <thead className="text-xs text-muted">
              <tr>
                <th className="p-3 text-start">{a.time}</th>
                <th className="p-3 text-start">{a.admin}</th>
                <th className="p-3 text-start">{a.action}</th>
                <th className="p-3 text-start">{a.folder}</th>
                <th className="p-3 text-start">{a.ip}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => (
                <tr key={`${e.at}-${i}`} className="border-t border-line">
                  <td className="whitespace-nowrap p-3">{fmt(e.at)}</td>
                  <td className="p-3">{e.adminName ?? "—"}</td>
                  <td className="p-3 font-semibold">{a.actions[e.action]}</td>
                  <td className="p-3 font-mono text-xs">
                    {e.folderId ?? (e.count !== undefined ? `${e.count} ${a.allFolders}` : "—")}
                  </td>
                  <td className="p-3 font-mono text-xs">{e.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AdminShell>
  );
}
