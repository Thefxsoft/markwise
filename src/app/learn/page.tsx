import { SignOut } from "@/components/sign-out";
import { Card, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { StartLesson } from "./start-lesson";

export const metadata = { title: "Home · Markwise" };

// Learner home. The tutor picker, diagnostic quiz and scheduled lessons arrive in later build steps.
export default async function LearnHome() {
  const { supabase, user } = await requireRole("student", "adult");
  const { data: me } = await supabase
    .from("learners")
    .select("first_name, enrolments(courses(name))")
    .eq("auth_user_id", user.id)
    .single();
  const courses = ((me?.enrolments ?? []) as unknown as { courses: { name: string } | null }[])
    .map((e) => e.courses?.name)
    .filter(Boolean);

  return (
    <Page title={`Hi ${me?.first_name ?? "there"}`}>
      <Card>
        <p className="text-base text-slate-700">
          You&apos;re set up for {courses.join(", ") || "your course"}. Scheduled voice lessons are on the way. For now you
          can have a text lesson with your tutor.
        </p>
      </Card>
      <StartLesson />
      <SignOut />
    </Page>
  );
}
