import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Calm, clear, high contrast, large tap targets. Mobile first.

export function Page({
  title,
  intro,
  wide = false,
  children,
}: {
  title: string;
  intro?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={`mx-auto w-full flex-1 px-5 py-8 ${wide ? "max-w-3xl" : "max-w-md"}`}>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      {intro && <div className="mt-2 text-base text-slate-700">{intro}</div>}
      <div className="mt-6 space-y-5">{children}</div>
    </main>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-900">{label}</span>
      {hint && <span className="mt-0.5 block text-sm text-slate-600">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

const inputClass =
  "block w-full min-h-12 rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900 " +
  "focus:border-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-200";

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={inputClass} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={inputClass} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea rows={5} {...props} className={inputClass.replace("min-h-12", "min-h-24") + " py-2"} />;
}

const STATUS_LOOK: Record<string, string> = {
  draft: "bg-slate-100 text-slate-800 border-slate-300",
  in_review: "bg-amber-50 text-amber-900 border-amber-300",
  live: "bg-emerald-50 text-emerald-900 border-emerald-300",
  retired: "bg-slate-50 text-slate-500 border-slate-200",
};
const STATUS_TEXT: Record<string, string> = { draft: "Draft", in_review: "Awaiting check", live: "Live", retired: "Retired" };

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-sm font-medium ${STATUS_LOOK[status] ?? ""}`}>
      {STATUS_TEXT[status] ?? status}
    </span>
  );
}

export function Checkbox({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex items-start gap-3 text-base text-slate-800">
      <input type="checkbox" {...props} className="mt-1 h-5 w-5 shrink-0 accent-indigo-700" />
      <span>{label}</span>
    </label>
  );
}

const buttonBase =
  "inline-flex min-h-12 w-full items-center justify-center rounded-lg px-4 text-base font-semibold " +
  "focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:opacity-60";

export function Button({ variant = "primary", ...props }: ComponentProps<"button"> & { variant?: "primary" | "secondary" }) {
  const look =
    variant === "primary"
      ? "bg-indigo-700 text-white hover:bg-indigo-800"
      : "border border-slate-400 bg-white text-slate-900 hover:bg-slate-50";
  return <button {...props} className={`${buttonBase} ${look}`} />;
}

export function ButtonLink({ variant = "primary", ...props }: ComponentProps<typeof Link> & { variant?: "primary" | "secondary" }) {
  const look =
    variant === "primary"
      ? "bg-indigo-700 text-white hover:bg-indigo-800"
      : "border border-slate-400 bg-white text-slate-900 hover:bg-slate-50";
  return <Link {...props} className={`${buttonBase} ${look}`} />;
}

export function Notice({ tone = "error", children }: { tone?: "error" | "info"; children: ReactNode }) {
  const look = tone === "error" ? "border-red-300 bg-red-50 text-red-900" : "border-indigo-200 bg-indigo-50 text-indigo-950";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-base ${look}`}>
      {children}
    </div>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-slate-300 bg-white p-4">{children}</div>;
}
