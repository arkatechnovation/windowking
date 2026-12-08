"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, LayoutDashboard, MessagesSquare } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";

export default function AdminDashboard() {
  return (
    <AdminWorkspace>{(session) => <>
      <p className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#286251]"><LayoutDashboard size={16} aria-hidden="true" /> Dashboard</p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Welcome, {session.username}.</h1>
      <p className="mt-3 text-sm leading-7 text-slate-500">You’re signed in to the Window King admin portal.</p>
      <div className="mt-10 grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-9">
          <span className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#143c35]"><MessagesSquare size={23} aria-hidden="true" /></span>
          <h2 className="text-xl font-semibold">Contact management</h2>
          <p className="mt-3 max-w-lg text-sm leading-7 text-slate-500">View website enquiries and update the showroom location on your contact page.</p>
          <Link href="/admin/contact" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#143c35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205448]">Manage contact <ArrowRight size={17} aria-hidden="true" /></Link>
          <Link href="/" target="_blank" rel="noopener noreferrer" className="mt-5 flex w-fit items-center gap-2 text-sm font-semibold text-[#143c35]">View website <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </section>
        <section className="rounded-2xl bg-[#143c35] p-7 text-white sm:p-9">
          <p className="text-xs uppercase tracking-widest text-emerald-100/70">Session details</p>
          <h2 className="mt-6 text-xl font-semibold">Signed in securely</h2>
          <dl className="mt-6 space-y-5 text-sm"><div><dt className="text-emerald-100/60">Administrator</dt><dd className="mt-1 break-all font-medium">{session.username}</dd></div><div><dt className="text-emerald-100/60">Session expires</dt><dd className="mt-1 font-medium">{new Date(session.expiresAt).toLocaleString()}</dd></div></dl>
          <p className="mt-7 border-t border-white/15 pt-5 text-xs leading-6 text-emerald-100/70">Close this tab to end access from this tab. Use Sign out to revoke your session immediately.</p>
        </section>
      </div>
    </>}</AdminWorkspace>
  );
}
