import { DownloadButtons } from "@/components/site/download";
import { Section, SitePage } from "@/components/site/section";

export const metadata = { title: "Safety and privacy · Markwise" };

export default function Safety() {
  return (
    <SitePage>
      <h1 className="text-3xl font-bold tracking-tight">Safety and privacy for parents</h1>
      <Section title="You hold the account">
        <p>Children never sign up alone. You create the account, confirm you&apos;re the parent or guardian, and set your child&apos;s login. We only ask for your child&apos;s first name and year: no surname, school, photo or date of birth.</p>
      </Section>
      <Section title="An AI tutor, not a friend">
        <p>The tutor always says it&apos;s an AI. It doesn&apos;t claim feelings or friendship, only teaches your child&apos;s syllabus, and steers back to the lesson if asked about anything else. There&apos;s no chat between learners and no streaks or guilt messages.</p>
      </Section>
      <Section title="Every message is checked">
        <p>Everything your child says and everything the tutor says is checked before it&apos;s shown or spoken. If your child mentions self-harm, abuse or danger, the lesson stops, they&apos;re shown UK helplines, and a trained person reviews it within one working day.</p>
      </Section>
      <Section title="Healthy limits">
        <p>No lessons between 10pm and 6am, and a break reminder after 45 minutes of continuous use (20 minutes for primary).</p>
      </Section>
      <Section title="Your data">
        <ul className="list-disc space-y-2 pl-6">
          <li>Voice is turned into text and the recording is deleted straight away. No voice identification and no emotion detection.</li>
          <li>You can read every lesson transcript.</li>
          <li>No adverts. Data is never sold, and never used to train AI.</li>
          <li>Stored in the UK or EU and encrypted.</li>
          <li>Export or delete your data any time in the app. It is deleted automatically 12 months after your subscription ends.</li>
        </ul>
      </Section>
      <DownloadButtons />
    </SitePage>
  );
}
