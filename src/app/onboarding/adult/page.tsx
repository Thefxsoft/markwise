import { redirect } from "next/navigation";
import { Notice, Page } from "@/components/ui";
import { getSession, homeFor } from "@/lib/auth";
import { coursesForStage, loadCatalogue } from "@/lib/catalogue";
import { AdultForm } from "./adult-form";

export const metadata = { title: "Set up your account · Markwise" };

export default async function AdultOnboardingPage() {
  const { user, role, supabase } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect(homeFor(role));

  const { stages, courses } = await loadCatalogue(supabase);
  const stage = stages.find((s) => s.account_model === "self");
  const options = stage ? coursesForStage(stage, courses) : [];

  return (
    <Page title="About you" intro="You'll hold your own account and get your own weekly progress report.">
      {options.length ? <AdultForm courses={options} /> : <Notice tone="info">Lessons for adult learners are coming soon.</Notice>}
    </Page>
  );
}
