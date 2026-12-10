"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, BookOpenText, Building2, Globe, House, Images, KeyRound, LayoutDashboard, LogOut, Menu, MessageSquareQuote, MessagesSquare, Package, PanelsTopLeft, X } from "lucide-react";
import { clearSession, getToken, sessionHeaders } from "./session";

export type AdminSession = { username: string; expiresAt: string };

export default function AdminWorkspace({ children }: { children: (session: AdminSession) => ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const modules = [
    { href: "/admin/dashboard", label: "Dashboard", description: "Overview and account", icon: LayoutDashboard },
    { href: "/admin/home", label: "Home", description: "Hero section slides", icon: House },
    { href: "/admin/testimonials", label: "Testimonials", description: "Client testimonials and Google reviews", icon: MessageSquareQuote },
    { href: "/admin/clients", label: "Clients", description: "Client names and logos", icon: Building2 },
    { href: "/admin/blogs", label: "Blogs", description: "Articles and rich text descriptions", icon: BookOpenText },
    { href: "/admin/seo", label: "SEO", description: "Page URLs and search metadata", icon: Globe },
    { href: "/admin/navbar", label: "Navbar", description: "Dropdown pages and display names", icon: Menu },
    { href: "/admin/contact", label: "Contact", description: "Enquiries and map location", icon: MessagesSquare },
    { href: "/admin/footer", label: "Footer", description: "Website footer content", icon: PanelsTopLeft },
    { href: "/admin/projects", label: "Projects", description: "Categories and project images", icon: Images },
    { href: "/admin/products", label: "Products", description: "Products and categories", icon: Package },
    { href: "/admin/password", label: "Change password", description: "Update your admin password", icon: KeyRound },
  ];
  const activeModule = modules.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));

  useEffect(() => {
    let active = true;
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const token = getToken();
        if (!token) { router.replace("/admin"); return; }
        const response = await fetch("/api/admin/session", { headers: sessionHeaders(token), cache: "no-store" });
        if (!active) return;
        if (response.status === 401) {
          clearSession();
          setSession(null);
          router.replace("/admin");
          return;
        }
        if (!response.ok) throw new Error("Session check failed");
        setSession(await response.json());
        setError("");
      } catch {
        if (active) { setSession(null); setError("Unable to verify your session. Please try again."); }
      } finally {
        checking = false;
      }
    };
    const pageHide = () => { setSession(null); };
    void check();
    const interval = window.setInterval(check, 30_000);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("pagehide", pageHide);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("pagehide", pageHide);
    };
  }, [router, retry]);

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const token = getToken();
      const response = await fetch("/api/admin/auth", { method: "DELETE", headers: token ? sessionHeaders(token) : {}, cache: "no-store" });
      if (!response.ok) throw new Error("Logout failed");
      clearSession();
      setSession(null);
      router.replace("/admin");
    } catch {
      setError("Unable to complete sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F6FB] px-6">
      <div role="status" className="text-center text-sm text-slate-600">{error || "Verifying your session…"}{error && <button onClick={() => setRetry((value) => value + 1)} className="mx-auto mt-5 block rounded-lg bg-[#362A71] px-5 py-3 text-white">Try again</button>}</div>
    </main>
  );

  return (
    <div className="min-h-screen bg-[#F7F6FB] text-slate-900 md:pl-64">
      {menuOpen && <button type="button" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-slate-950/50 md:hidden" aria-label="Close module navigation" />}
      <aside id="admin-sidebar" onKeyDown={(event) => { if (event.key === "Escape") setMenuOpen(false); }} className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-64 flex-col overflow-hidden bg-[#362A71] text-white transition-transform duration-200 md:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full invisible md:visible"}`}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-6 py-7">
          <Link href="/admin/dashboard" onClick={() => setMenuOpen(false)} className="text-lg font-bold tracking-widest">WINDOW KING<span className="mt-2 block text-[10px] font-medium tracking-[0.25em] text-violet-100/60">ADMINISTRATION</span></Link>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close module navigation" className="rounded-lg p-1 text-violet-100 hover:bg-white/10 md:hidden"><X size={20} aria-hidden="true" /></button>
        </div>
        <nav aria-label="Admin navigation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-7">
          <p className="mb-4 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-100/50">Modules</p>
          <div className="space-y-2">{modules.map((item) => {
            const active = activeModule?.href === item.href;
            return <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} aria-current={active ? "page" : undefined} className={`flex items-start gap-3 rounded-xl border px-3 py-4 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-200 ${active ? "border-[#F85A21] bg-[#F85A21] text-white" : "border-transparent text-violet-50/70 hover:bg-white/5 hover:text-white"}`}><item.icon size={20} className="mt-0.5 shrink-0" aria-hidden="true" /><span><span className="block text-sm font-semibold">{item.label}</span><span className={`mt-1 block text-[11px] ${active ? "text-white/90" : "text-violet-100/55"}`}>{item.description}</span></span></Link>;
          })}</div>
        </nav>
        <div className="shrink-0 border-t border-white/10 p-6">
          <p className="text-[10px] uppercase tracking-wider text-violet-100/50">Signed in as</p>
          <p className="mt-1 break-all text-sm font-medium">{session.username}</p>
          <button onClick={signOut} disabled={busy} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium hover:bg-white/10 disabled:opacity-50"><LogOut size={16} aria-hidden="true" />{busy ? "Signing out…" : "Sign out"}</button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setMenuOpen(true)} aria-label="Open module navigation" aria-expanded={menuOpen} aria-controls="admin-sidebar" className="rounded-lg border border-slate-200 p-2 text-[#362A71] md:hidden"><Menu size={20} aria-hidden="true" /></button><p className="text-sm text-slate-500">Admin panel <span className="mx-2 text-slate-300" aria-hidden="true">/</span><span className="font-semibold text-slate-800">{activeModule?.label || "Workspace"}</span></p></div>
          <Link href="/" target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-[#362A71]"><span className="hidden sm:inline">View website</span><ArrowUpRight size={18} aria-hidden="true" /><span className="sr-only sm:hidden">View website</span></Link>
        </header>
        <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          {error && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
          {children(session)}
        </main>
      </div>
    </div>
  );
}
