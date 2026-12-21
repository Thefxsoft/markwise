import { ApiError, route } from "@/lib/api/session";
import { getBilling, syncAccount } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Called by the app straight after a purchase or restore, so lessons unlock
// without waiting for the webhook.
export const POST = route(["parent", "adult"], async ({ user }) => {
  const admin = createAdminClient();
  try {
    await syncAccount(admin, user.id);
  } catch (e) {
    console.error("billing sync failed", e);
    throw new ApiError(502, "We couldn't check your purchase just now. It will update within a few minutes.");
  }
  return getBilling(admin, user.id);
});
