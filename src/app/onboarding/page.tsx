import { redirect } from "next/navigation";
import { ButtonLink, Notice, Page } from "@/components/ui";
import { getSession, homeFor } from "@/lib/auth";
import { loadCatalogue } from "@/lib/catalogue";

export const metadata = { title: "Who is Markwise for? · Markwise" };

export default async function OnboardingPage() {
  const { user, role, supabase } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect(homeFor(role));

  const { stages } = await loadCatalogue(supabase);
  const forChildren = stages.some((s) => s.account_model === "parent_holds");
  const forAdults = stages.some((s) => s.account_model === "self");

  return (
    <Page title="Who is the tutor for?">
      {forChildren && <ButtonLink href="/onboarding/parent">My child</ButtonLink>}
      {forAdults ? (
        <ButtonLink href="/onboarding/adult" variant="secondary">
          Me (I&apos;m 18 or over)
        </ButtonLink>
      ) : (
        <Notice tone="info">Lessons for adult learners are coming soon. Right now Markwise is open to GCSE students, set up by a parent.</Notice>
      )}
    </Page>
  );
}
