import { redirect } from "next/navigation";
import { DownloadButtons } from "@/components/site/download";
import { Section, SitePage } from "@/components/site/section";
import { getSession, homeFor } from "@/lib/auth";

// The website informs and sends families to the app. Lessons happen in the
// iPhone and Android apps. Teachers sign in here to manage content.
export default async function Home() {
  const { user, role } = await getSession();
  if (user && role === "admin") redirect(homeFor(role));
  return (
    <SitePage>
      <section className="space-y-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">A spoken AI tutor that follows your exam board</h1>
        <p className="text-lg leading-relaxed text-slate-800">
          Markwise gives your child booked lessons with an AI tutor, matched to their year, subject and exam board. The tutor starts each lesson at
          the time you set, teaches one idea at a time, and you get a report every Sunday.
        </p>
        <p className="text-base font-semibold text-indigo-900">Starting with GCSE Maths (AQA), Years 10 and 11. 14-day free trial.</p>
        <DownloadButtons />
      </section>

      <Section title="How a lesson works">
        <ol className="list-decimal space-y-2 pl-6">
          <li>At lesson time your child gets a reminder, opens the app and the tutor starts the lesson.</li>
          <li>A quick recap, one new idea with a worked example, then practice questions.</li>
          <li>When they get stuck, the tutor gives a hint, then another, then one worked step. It doesn&apos;t just hand over the answer.</li>
          <li>Every question and solution comes from teacher-written content, checked by a second teacher.</li>
          <li>Each lesson updates their score for every topic, so the next lesson works on what needs it most.</li>
        </ol>
      </Section>

      <Section title="You see everything">
        <p>A weekly report shows lessons attended, topics covered, strengths, what needs work and what next week covers. You can read the full transcript of every lesson.</p>
      </Section>

      <Section title="Built for children's safety">
        <p>
          The tutor is clearly an AI, keeps to the syllabus and never claims to be a friend. Every message is checked. If your child says something
          worrying, the lesson stops, they&apos;re shown where to get help, and a trained person reviews it. No adverts, and your child&apos;s data is never sold or
          used to train AI.
        </p>
      </Section>

      <Section title="Honest about what it is">
        <p>
          Markwise doesn&apos;t replace a teacher and can&apos;t promise a grade. Its answers are checked against verified solutions, but it can still make
          mistakes, so every lesson has a report-a-mistake button and teachers fix reports within two working days.
        </p>
      </Section>

      <DownloadButtons />
    </SitePage>
  );
}
