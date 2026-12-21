import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tutaira: Your AI Tutor",
  description: "Spoken lessons with an AI tutor that follows your exam board.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-md items-center justify-between px-5 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight text-indigo-800">
              Tutaira <span className="font-normal text-slate-600">· Your AI Tutor</span>
            </Link>
          </div>
        </header>
        {/* Pages read the session, so they stream in after the static header. */}
        <Suspense fallback={<main className="flex-1" aria-busy="true" />}>{children}</Suspense>
      </body>
    </html>
  );
}
