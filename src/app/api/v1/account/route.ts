import { ApiError, jsonBody, route } from "@/lib/api/session";
import { createAdultAccount, createParentAccount } from "@/lib/services/accounts";
import { deleteAccount, PrivacyError } from "@/lib/services/privacy";

// After signing up with Supabase auth, the app creates the account:
// { kind: "parent", first_name, guardian: true, terms: true }
// { kind: "adult", first_name, adult: true, terms: true, course_id, tier?, current_grade?, target_grade?, goal?, lesson_minutes }
export const POST = route(["none"], async ({ supabase, user }, request) => {
  const body = await jsonBody(request);
  const res =
    body.kind === "parent"
      ? await createParentAccount(supabase, body)
      : body.kind === "adult"
        ? await createAdultAccount(supabase, user.id, body)
        : { ok: false as const, error: "Choose who the tutor is for." };
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true };
});

// Delete my data: { confirm: "DELETE" } removes the account, every learner on
// it and all their data.
export const DELETE = route(["parent", "adult"], async ({ user }, request) => {
  const body = await jsonBody(request);
  try {
    await deleteAccount(user.id, body.confirm);
  } catch (e) {
    if (e instanceof PrivacyError) throw new ApiError(400, e.message);
    throw e;
  }
  return { ok: true };
});
