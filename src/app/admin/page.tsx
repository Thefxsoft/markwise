import { SignOut } from "@/components/sign-out";
import { Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Admin · Markwise" };

// Content manager and review queues arrive in build steps 2 and 8.
export default async function AdminHome() {
  await requireRole("admin");
  return (
    <Page title="Admin">
      <p className="text-base text-slate-700">Content manager and review queues are coming in the next build steps.</p>
      <SignOut />
    </Page>
  );
}
