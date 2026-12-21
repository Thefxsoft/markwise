import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOut } from "@/components/sign-out";
import { TutorAvatar, type Look } from "@/components/tutor/avatar";
import { ButtonLink, Card, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { StartLesson } from "./start-lesson";

export const metadata = { title: "Home · Markwise" };

// Learner home. Scheduled lessons arrive in build step 6.
export default async function LearnHome() {
  const { supabase, user } = await requireRole("student", "adult");
  const { data: me } = await supabase
    .from("learners")
    .select("first_name, tutor_name, tutor_characters(look), enrolments(is_active, courses(name), diagnostics(status))")
    .eq("auth_user_id", user.id)
    .single();
  const look = (me?.tutor_characters as unknown as { look: Look } | null)?.look;
  if (!look) redirect("/learn/tutor"); // first login: choose a tutor

  const enrolments = (me?.enrolments ?? []) as unknown as {
    is_active: boolean;
    courses: { name: string } | null;
    diagnostics: { status: string }[] | { status: string } | null;
  }[];
  const courses = enrolments.map((e) => e.courses?.name).filter(Boolean);
  const quizDone = enrolments
    .filter((e) => e.is_active)
    .every((e) => [e.diagnostics].flat().some((d) => d?.status === "completed"));

  return (
    <Page title={`Hi ${me?.first_name ?? "there"}`}>
      <Card>
        <div className="flex items-center gap-4">
          <TutorAvatar look={look} size={96} label={`${me?.tutor_name ?? "Your tutor"}, your AI tutor`} />
          <div>
            <p className="text-lg font-semibold">{me?.tutor_name ?? "Your tutor"}</p>
            <p className="text-sm text-slate-600">Your AI tutor for {courses.join(", ") || "your course"}</p>
            <Link href="/learn/tutor" className="text-sm font-semibold text-indigo-800 underline">
              Change tutor
            </Link>
          </div>
        </div>
      </Card>
      {quizDone ? (
        <StartLesson />
      ) : (
        <Card>
          <p className="text-base font-semibold">First, a short starting quiz</p>
          <p className="mt-1 text-sm text-slate-600">
            About 15 minutes. It shows your tutor what you know, so lessons start in the right place.
          </p>
          <div className="mt-3">
            <ButtonLink href="/learn/quiz">Start the quiz</ButtonLink>
          </div>
        </Card>
      )}
      <SignOut />
    </Page>
  );
}
