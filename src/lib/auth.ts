import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "parent" | "adult" | "student" | "none";

export async function getSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, role: "none" as Role };
  const { data } = await supabase.rpc("my_role");
  return { supabase, user, role: (data ?? "none") as Role };
}

// Where each kind of user lands after signing in.
export function homeFor(role: Role) {
  switch (role) {
    case "admin":
      return "/admin";
    case "parent":
      return "/parent";
    case "adult":
    case "student":
      return "/learn";
    default:
      return "/onboarding";
  }
}

// Use at the top of a private page or layout. Sends anyone else to their own home.
export async function requireRole(...allowed: Role[]) {
  const session = await getSession();
  if (!session.user) redirect("/login");
  if (!allowed.includes(session.role)) redirect(homeFor(session.role));
  return session as typeof session & { user: NonNullable<typeof session.user> };
}
