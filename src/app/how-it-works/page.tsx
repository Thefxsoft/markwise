import { DownloadButtons } from "@/components/site/download";
import { Section, SitePage } from "@/components/site/section";

export const metadata = { title: "How it works · Markwise" };

export default function HowItWorks() {
  return (
    <SitePage>
      <h1 className="text-3xl font-bold tracking-tight">How Markwise works</h1>
      <Section title="1. Set up in the app">
        <p>
          Download the app, sign up as a parent, and add your child with just their first name, year, subject, exam board and target grade. Pick the
          days and times for lessons. Three a week is a good start.
        </p>
      </Section>
      <Section title="2. Your child chooses their tutor">
        <p>Your child signs in with a username and PIN you set. They pick one of six animated tutors and a voice, then take a 15-minute quiz so the tutor knows where to start.</p>
      </Section>
      <Section title="3. Booked lessons, led by the tutor">
        <p>
          A 25-minute GCSE lesson has a recap, one new idea with a worked example, guided practice with hints, a short quiz and a summary. Your child talks
          to the tutor, or types if they prefer, and can work things out on a scratchpad.
        </p>
      </Section>
      <Section title="4. It learns what your child needs">
        <p>Every topic has a score. Each lesson mixes the weakest topics, review of earlier ones and a little stretch, and fixes gaps in earlier topics first.</p>
      </Section>
      <Section title="5. A report every Sunday">
        <p>See attendance, topics covered with scores before and after, the mistakes that keep coming back, and one thing you can do to help.</p>
      </Section>
      <DownloadButtons />
    </SitePage>
  );
}
