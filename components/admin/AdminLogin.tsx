"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { clearSession, getToken, SESSION_KEY, sessionHeaders } from "./session";

export default function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [lockEnd, setLockEnd] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const token = getToken();
        if (token) {
          const response = await fetch("/api/admin/session", { headers: sessionHeaders(token), cache: "no-store" });
          if (response.ok) { router.replace("/admin/dashboard"); return; }
          if (response.status === 401) clearSession();
        }
        const response = await fetch("/api/admin/auth", { cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        if (!response.ok) setError(data.message);
        if (data.retryAfter) {
          setLockEnd(Date.now() + data.retryAfter * 1000);
          setSeconds(data.retryAfter);
        }
      } catch {
        if (active) setError("Unable to connect. Please check your connection and try again.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void initialize();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!lockEnd) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((lockEnd - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) { setLockEnd(0); setError(""); }
    };
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [lockEnd]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checking || seconds) return;
    setBusy(true);
    setError("");
    try {
      // Confirm tab storage works before creating a server session.
      sessionStorage.setItem("windowking.storage-check", "1");
      sessionStorage.removeItem("windowking.storage-check");
      const response = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setPassword("");
        if (data.retryAfter) {
          setLockEnd(Date.now() + data.retryAfter * 1000);
          setSeconds(data.retryAfter);
        }
        setError(data.message + (data.remaining ? ` ${data.remaining} attempt${data.remaining === 1 ? "" : "s"} remaining.` : ""));
        return;
      }
      sessionStorage.setItem(SESSION_KEY, data.token);
      setPassword("");
      router.replace("/admin/dashboard");
    } catch {
      setError("Unable to sign in. Check your connection and allow session storage in your browser.");
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || checking || seconds > 0;
  return (
    <main className="min-h-screen bg-[#f5f6f3] text-slate-900 lg:grid lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#143c35] px-8 py-10 text-white sm:px-14 lg:min-h-screen lg:px-16 lg:py-14">
        <div className="pointer-events-none absolute -right-20 top-1/4 h-96 w-80 rotate-12 rounded-t-full border-[22px] border-white/5" aria-hidden="true" />
        <Link href="/" className="relative w-fit text-xl font-bold tracking-[0.15em]">WINDOW KING<span className="mt-2 block text-[10px] font-normal tracking-[0.3em] text-emerald-200/70">ADMINISTRATION</span></Link>
        <div className="relative my-14 max-w-md lg:my-24">
          <span className="mb-6 inline-flex rounded-full border border-white/20 px-3 py-1.5 text-xs tracking-wider text-emerald-100">ADMIN PORTAL</span>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">A clear view.<br />A secure workspace.</h1>
          <p className="mt-6 max-w-sm text-sm leading-7 text-emerald-50/70">Welcome to the Window King administration portal. Sign in to access your dashboard.</p>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-emerald-100/70"><ShieldCheck size={16} aria-hidden="true" /> Authorized administrators only</p>
      </aside>

      <div className="flex items-center justify-center px-6 py-14 sm:px-12 lg:py-20">
        <div className="w-full max-w-md">
          <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-900/10 bg-white text-[#143c35]"><LockKeyhole size={23} aria-hidden="true" /></div>
          <h2 className="text-3xl font-semibold tracking-tight">Admin sign in</h2>
          <p className="mb-9 mt-3 text-sm leading-6 text-slate-500">Enter your credentials to continue to your dashboard.</p>
          <form onSubmit={submit} className="space-y-5">
            <div>
              <label htmlFor="admin-username" className="mb-2 block text-sm font-medium">Username</label>
              <input id="admin-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={120} value={username} onChange={(event) => setUsername(event.target.value)} disabled={disabled} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60" placeholder="Your admin username" />
            </div>
            <div>
              <label htmlFor="admin-password" className="mb-2 block text-sm font-medium">Password</label>
              <div className="relative">
                <input id="admin-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} disabled={disabled} className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-4 pr-12 text-sm outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60" placeholder="Enter your password" />
                <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 rounded-r-xl px-4 text-slate-500 focus-visible:outline-2 focus-visible:outline-emerald-700">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">{error}</p>}
            {seconds > 0 && <div role="timer" aria-label="Time until you can sign in" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900"><p className="font-medium">Sign-in temporarily locked</p><p className="mt-1">Try again in <span className="font-mono font-semibold tabular-nums">{Math.floor(seconds / 60).toString().padStart(2, "0")}:{(seconds % 60).toString().padStart(2, "0")}</span></p></div>}
            <button disabled={disabled} type="submit" className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#143c35] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#205448] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{checking ? "Checking session…" : busy ? "Signing in…" : seconds ? "Please wait" : "Sign in"}{!disabled && <ArrowRight size={17} aria-hidden="true" />}</button>
          </form>
          <p className="mt-6 text-xs leading-6 text-slate-500">For your security, three consecutive failed attempts lock sign-in for 15 minutes. Your session is limited to this browser tab.</p>
          <Link href="/" className="mt-9 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-[#143c35]"><ArrowLeft size={15} aria-hidden="true" /> Back to website</Link>
        </div>
      </div>
    </main>
  );
}
