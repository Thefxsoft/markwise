import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/reports/email";

// Emails about safeguarding flags. They carry no details of what was said:
// the reviewer reads that in the admin area, behind sign-in.

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function leadEmail(subject: string, line: string, flagId: string) {
  const url = `${site()}/admin/flags/${flagId}`;
  return { subject, text: `${line}\n\nOpen it here (sign-in needed): ${url}`, html: `<p>${esc(line)}</p><p><a href="${esc(url)}">Open the flag</a> (sign-in needed)</p>` };
}

// To the named safeguarding lead (SAFEGUARDING_EMAIL) as soon as a flag is raised.
export async function alertSafeguardingLead(flagId: string) {
  const to = process.env.SAFEGUARDING_EMAIL;
  if (!to) {
    console.error("SAFEGUARDING_EMAIL is not set: safeguarding flag", flagId, "was raised with nobody emailed");
    return false;
  }
  return sendEmail(to, leadEmail("Markwise: safeguarding flag to review", "A lesson was stopped and a safeguarding flag needs review within one working day.", flagId));
}

// Run by the scheduler: a second email once a safeguarding flag passes its deadline.
export async function escalateOverdueFlags(admin: SupabaseClient, now: Date) {
  const { data } = await admin
    .from("flags")
    .select("id")
    .eq("kind", "safeguarding")
    .in("status", ["open", "in_review"])
    .lt("due_at", now.toISOString())
    .is("escalated_at", null)
    .limit(20);
  let sent = 0;
  for (const f of data ?? []) {
    // Claim it first so two scheduler runs never both send.
    const { data: claimed } = await admin.from("flags").update({ escalated_at: now.toISOString() }).eq("id", f.id).is("escalated_at", null).select("id");
    if (!claimed?.length) continue;
    const to = process.env.SAFEGUARDING_EMAIL;
    if (to) {
      await sendEmail(to, leadEmail("Markwise: OVERDUE safeguarding flag", "A safeguarding flag has passed its one-working-day review deadline.", f.id)).catch((e) =>
        console.error("escalation email failed", e),
      );
      sent++;
    }
  }
  return sent;
}

// Sent only when the reviewer chooses to, after deciding the concern is not about home.
export async function notifyParentOfFlag(admin: SupabaseClient, flagId: string) {
  const { data: flag } = await admin
    .from("flags")
    .select("id, kind, lesson_id, parent_notified_at, learners(first_name, account_id, is_account_holder), lessons(started_at)")
    .eq("id", flagId)
    .maybeSingle();
  if (!flag || flag.kind !== "safeguarding") throw new Error("Only safeguarding flags are sent to parents.");
  const learner = flag.learners as unknown as { first_name: string; account_id: string; is_account_holder: boolean } | null;
  if (!learner || learner.is_account_holder) throw new Error("This learner is an adult, so there is no parent to tell.");
  if (flag.parent_notified_at) return false;
  const { data: holder } = await admin.auth.admin.getUserById(learner.account_id);
  const email = holder.user?.email;
  if (!email) throw new Error("The parent has no email address on file.");
  const when = (flag.lessons as unknown as { started_at: string | null } | null)?.started_at;
  const date = when ? new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }) : "recently";
  // Placeholder wording until the safeguarding adviser signs it off.
  const text = [
    `Something ${learner.first_name} said in a Markwise lesson on ${date} raised a concern, so the AI tutor paused the lesson and showed them where to get help.`,
    "A trained member of our team has reviewed it. You can read the full lesson transcript in the Markwise app.",
    "If you think your child is in immediate danger, call 999. For advice, you can contact the NSPCC helpline on 0808 800 5000.",
  ].join("\n\n");
  const sent = await sendEmail(email, {
    subject: `About ${learner.first_name}'s Markwise lesson`,
    text,
    html: text.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join(""),
  });
  if (sent) await admin.from("flags").update({ parent_notified_at: new Date().toISOString(), notify_parent: true }).eq("id", flagId);
  return sent;
}
