import "server-only";

// Email through Resend. Without RESEND_API_KEY (local work), emails are skipped
// and the report still appears in the app.
export async function sendEmail(to: string, msg: { subject: string; text: string; html: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Markwise <reports@markwise.example>",
      to: [to],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    }),
  });
  if (!res.ok) throw new Error(`Resend failed: ${res.status}`);
  return true;
}
