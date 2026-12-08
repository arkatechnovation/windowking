"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import { clearSession } from "./session";

export default function AdminPassword() {
  const request = useAdminRequest();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (newPassword !== confirmPassword) { setError("New passwords do not match."); return; }
    setBusy(true);
    try {
      await request("/api/admin/password", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      clearSession();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setChanged(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to change your password.");
    } finally {
      setBusy(false);
    }
  }

  if (changed) return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f6f3] px-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8">
        <h1 className="text-2xl font-semibold text-slate-900">Password changed</h1>
        <p role="status" className="mt-3 text-sm leading-7 text-slate-600">All admin sessions have been signed out. Sign in with your new password.</p>
        <Link href="/admin" className="mt-6 inline-block rounded-lg bg-[#143c35] px-5 py-3 text-sm font-semibold text-white">Sign in</Link>
      </div>
    </main>
  );

  const inputClass = "mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm focus:border-[#143c35] focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:opacity-60";
  return <AdminWorkspace>{() => <>
    <h1 className="text-3xl font-semibold tracking-tight">Change password</h1>
    <p className="mt-3 text-sm leading-7 text-slate-500">Choose a password of 12 to 256 characters. Changing it signs out all admin sessions.</p>
    <form onSubmit={submit} className="mt-8 max-w-xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <label className="block text-sm font-medium">Current password<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={256} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={busy} className={inputClass} /></label>
      <label className="block text-sm font-medium">New password<input type="password" name="newPassword" autoComplete="new-password" required minLength={12} maxLength={256} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={busy} className={inputClass} /></label>
      <label className="block text-sm font-medium">Confirm new password<input type="password" name="confirmPassword" autoComplete="new-password" required minLength={12} maxLength={256} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={busy} className={inputClass} /></label>
      <button type="submit" disabled={busy} className="rounded-lg bg-[#143c35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205448] disabled:opacity-50">{busy ? "Changing password..." : "Change password"}</button>
    </form>
  </>}</AdminWorkspace>;
}
