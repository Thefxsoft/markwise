import { redirect } from "next/navigation";
import { Page } from "@/components/ui";
import { getSession, homeFor } from "@/lib/auth";
import { ParentForm } from "./parent-form";

export const metadata = { title: "Set up a parent account · Markwise" };

export default async function ParentOnboardingPage() {
  const { user, role } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect(homeFor(role));
  return (
    <Page title="About you" intro="You'll hold the account, pay, and see every lesson and report.">
      <ParentForm />
    </Page>
  );
}
