import { route } from "@/lib/api/session";
import { getBilling } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Plan, trial, renewal and voice hours for the signed-in account holder.
export const GET = route(["parent", "adult"], async ({ user }) => getBilling(createAdminClient(), user.id));
