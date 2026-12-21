import { route } from "@/lib/api/session";
import { listReports } from "@/lib/services/progress";

// Weekly reports sent to this account, newest first. ?learner=<id> filters.
export const GET = route(["parent", "adult"], async ({ supabase }, request) => {
  const learner = new URL(request.url).searchParams.get("learner") ?? undefined;
  return { reports: await listReports(supabase, learner) };
});
