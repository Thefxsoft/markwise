import { DownloadButtons } from "@/components/site/download";
import { Section, SitePage } from "@/components/site/section";

export const metadata = { title: "Pricing · Markwise" };

const plans = [
  { name: "Standard", price: "£24.99 a month", points: ["8 hours of voice lessons a month", "Unlimited lessons by typing", "Weekly report and full transcripts"] },
  { name: "Premium", price: "£44.99 a month", points: ["20 hours of voice lessons a month", "Everything in Standard"] },
];

export default function Pricing() {
  return (
    <SitePage>
      <h1 className="text-3xl font-bold tracking-tight">Pricing</h1>
      <p className="text-lg text-slate-800">Every plan starts with a 14-day free trial. Prices include VAT. You subscribe in the app, through the App Store or Google Play.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {plans.map((p) => (
          <div key={p.name} className="rounded-xl border border-slate-300 bg-white p-5">
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <p className="mt-1 text-2xl font-bold text-indigo-900">{p.price}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-base text-slate-800">
              {p.points.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Section title="Ways to save">
        <ul className="list-disc space-y-2 pl-6">
          <li>Pay yearly and save 20%.</li>
          <li>Each extra child on the same account is half price.</li>
          <li>An exam pass covers you with one payment until the end of the summer exams.</li>
        </ul>
      </Section>
      <Section title="If voice hours run out">
        <p>Lessons carry on by typing, and you can buy 5 more voice hours in the app.</p>
      </Section>
      <Section title="Cancelling">
        <p>Cancel any time in your App Store or Google Play settings. The app has a button that takes you there. You keep access until the end of the period you paid for.</p>
      </Section>
      <DownloadButtons />
    </SitePage>
  );
}
