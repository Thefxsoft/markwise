import type { PostgrestError } from "@supabase/supabase-js";

// Messages raised by our own database rules are written for people; show them.
// Anything else gets a plain fallback.
export function dbError(error: PostgrestError | null, fallback = "That didn't save. Please try again."): string | undefined {
  if (!error) return undefined;
  if (error.code === "P0001") return error.message;
  if (error.code === "23505") return "Something with that name or reference already exists.";
  if (error.code === "23514") return "One of the values isn't allowed. Check the form and try again.";
  return fallback;
}
