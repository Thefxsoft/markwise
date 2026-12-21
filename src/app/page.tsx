import { redirect } from "next/navigation";
import { ButtonLink, Page } from "@/components/ui";
import { getSession, homeFor } from "@/lib/auth";

// Placeholder home. The full public website is a later build step.
export default async function Home() {
  const { user, role } = await getSession();
  if (user) redirect(homeFor(role));
  return (
    <Page
      title="A spoken AI tutor that follows your exam board"
      intro="Scheduled lessons, matched to your child's year, subject and exam board, with a weekly report for you."
    >
      <ButtonLink href="/signup">Start free trial</ButtonLink>
      <ButtonLink href="/login" variant="secondary">
        Log in
      </ButtonLink>
    </Page>
  );
}
