import Link from "next/link";
import type { ReactNode } from "react";

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10">
      <div className="space-y-12">{children}</div>
      <footer className="mt-16 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-6 text-base text-slate-700">
        <Link href="/how-it-works" className="underline">How it works</Link>
        <Link href="/pricing" className="underline">Pricing</Link>
        <Link href="/safety" className="underline">Safety and privacy</Link>
        <Link href="/terms" className="underline">Terms</Link>
        <Link href="/privacy" className="underline">Privacy notice</Link>
        <Link href="/privacy/children" className="underline">Privacy notice for children</Link>
        <Link href="/login" className="underline">Teacher login</Link>
      </footer>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="space-y-3 text-lg leading-relaxed text-slate-800">{children}</div>
    </section>
  );
}
