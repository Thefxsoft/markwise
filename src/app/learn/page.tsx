import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOut } from "@/components/sign-out";
import { TutorAvatar, type Look } from "@/components/tutor/avatar";
import { Card, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { StartLesson } from "./start-lesson";

export const metadata = { title: "Home · Markwise" };

// Learner home. The diagnostic quiz and scheduled lessons arrive in later build steps.
export default async function LearnHome() {
  const { supabase, user } = await requireRole("student", "adult");
  const { data: me } = await supabase
    .from("learners")
    .select("first_name, tutor_name, tutor_characters(look), enrolments(courses(name))")
    .eq("auth_user_id", user.id)
    .single();
  const look = (me?.tutor_characters as unknown as { look: Look } | null)?.look;
  if (!look) redirect("/learn/tutor"); // first login: choose a tutor

  const courses = ((me?.enrolments ?? []) as unknown as { courses: { name: string } | null }[])
    .map((e) => e.courses?.name)
    .filter(Boolean);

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
      <StartLesson />
      <SignOut />
    </Page>
  );
}
