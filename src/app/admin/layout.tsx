import Link from "next/link";
import { SignOut } from "@/components/sign-out";
import { requireRole } from "@/lib/auth";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireRole("admin");
  return (
    <>
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap gap-x-5 px-5 py-2 text-base">
          <Link href="/admin" className="min-h-10 py-2 font-semibold text-indigo-800">Content</Link>
          <Link href="/admin/review" className="min-h-10 py-2 font-semibold text-indigo-800">Review queue</Link>
          <Link href="/admin/flags" className="min-h-10 py-2 font-semibold text-indigo-800">Flags</Link>
          <Link href="/admin/catalogue" className="min-h-10 py-2 font-semibold text-indigo-800">Stages and courses</Link>
        </div>
      </nav>
      {children}
      <div className="mx-auto w-full max-w-3xl px-5 pb-8">
        <SignOut />
      </div>
    </>
  );
}
