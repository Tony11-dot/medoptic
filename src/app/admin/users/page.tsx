"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { inputClsFull as inputCls } from "@/components/admin/adminUi";
import type { PublicAdminUser } from "@/lib/adminUsers";

// Add and remove admin users. Owner only: the API refuses anyone else (403).
export default function AdminUsersPage() {
  const toast = useToast();
  const { t } = useI18n();
  const u = t.admin.users;
  const [users, setUsers] = useState<PublicAdminUser[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    fetch("/api/admin-users")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((data) => current && setUsers(data.users ?? []))
      .catch(() => {
        if (!current) return;
        toast.error(u.loadError);
        setUsers((prev) => prev ?? []);
      });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "" }));
        return toast.error(u.errors[error as keyof typeof u.errors] ?? u.loadError);
      }
      toast.success(u.added);
      setForm({ name: "", email: "", password: "" });
      setRefresh((n) => n + 1);
    } finally {
      setSaving(false);
    }
  }

  async function remove(user: PublicAdminUser) {
    if (!window.confirm(u.removeConfirm)) return;
    const res = await fetch(`/api/admin-users/${user.id}`, { method: "DELETE" });
    if (!res.ok) return toast.error(u.loadError);
    toast.success(u.removed);
    setRefresh((n) => n + 1);
  }

  async function resetTwoFactor(user: PublicAdminUser) {
    if (!window.confirm(t.admin.twoFactor.resetConfirm)) return;
    const res = await fetch(`/api/admin-users/${user.id}/2fa`, { method: "DELETE" });
    if (!res.ok) return toast.error(t.admin.twoFactor.error);
    toast.success(t.admin.twoFactor.resetDone);
  }

  return (
    <AdminShell>
      <h1 className="text-2xl font-extrabold text-ink">{u.title}</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">{u.subtitle}</p>
      <p className="mt-1 max-w-2xl text-sm text-muted">{u.ownerNote}</p>

      <form onSubmit={add} className="mt-6 max-w-md space-y-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">{u.name}</span>
          <input required maxLength={80} autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">{u.email}</span>
          <input required type="email" dir="ltr" maxLength={120} autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">{u.password}</span>
          <input required type="password" dir="ltr" minLength={10} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} />
          <span className="mt-1 block text-xs text-muted">{u.passwordHint}</span>
        </label>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? u.adding : u.add}
          </Button>
        </div>
      </form>

      <section className="mt-6 overflow-x-auto rounded-2xl border border-line bg-white p-2 shadow-sm">
        {users === null ? (
          <p className="p-4 text-muted">{t.admin.loading}</p>
        ) : users.length === 0 ? (
          <p className="m-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{u.empty}</p>
        ) : (
          <table className="w-full text-start text-sm">
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-line first:border-0">
                  <td className="p-3 font-semibold">{user.name}</td>
                  <td className="p-3" dir="ltr">{user.email}</td>
                  <td className="p-3 text-xs text-muted">
                    {u.addedBy} {user.createdBy}
                  </td>
                  <td className="p-3 text-end">
                    <Button variant="secondary" size="sm" onClick={() => resetTwoFactor(user)} className="me-2">
                      {t.admin.twoFactor.resetUser}
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => remove(user)}>
                      {u.remove}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AdminShell>
  );
}
