import "server-only";
import { createClient as createSupabase, type SupabaseClient, type User } from "@supabase/supabase-js";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role } from "@/lib/auth";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { createClient as createCookieClient } from "@/lib/supabase/server";

// Who is calling an API route. The iPhone and Android apps send the Supabase
// access token as "Authorization: Bearer <token>"; the website sends its
// session cookie. Either way the client acts as that user, so row-level
// security applies exactly as it does on the website.

export type ApiSession = { supabase: SupabaseClient; user: User; role: Role };

export async function getApiSession(request: Request): Promise<ApiSession | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : null;

  const supabase: SupabaseClient = token
    ? createSupabase(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : await createCookieClient();

  const { data, error } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: role } = await supabase.rpc("my_role");
  return { supabase, user: data.user, role: (role ?? "none") as Role };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const fail = (status: number, message: string) => NextResponse.json({ error: message }, { status });

// Wraps a route: checks the caller's role, turns ApiError into JSON, and
// hides anything unexpected behind a plain message.
export function route<C>(
  roles: Role[] | "any",
  handler: (s: ApiSession, request: Request, ctx: C) => Promise<Response | object>,
) {
  return async (request: Request, ctx: C): Promise<Response> => {
    try {
      const session = await getApiSession(request);
      if (!session) return fail(401, "Please sign in again.");
      if (roles !== "any" && !roles.includes(session.role)) return fail(403, "You can't do that from this account.");
      const out = await handler(session, request, ctx);
      return out instanceof Response ? out : NextResponse.json(out);
    } catch (e) {
      unstable_rethrow(e); // let Next.js handle its own control-flow errors
      if (e instanceof ApiError) return fail(e.status, e.message);
      console.error("api route failed", e);
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    throw new ApiError(400, "That request wasn't valid.");
  }
}
