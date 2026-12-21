import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { syncAccount } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function authorised(header: string | null) {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

// RevenueCat calls this on every purchase, renewal, cancellation, refund or
// billing problem. Rather than trust the event's order, we re-read the
// customer from RevenueCat and recompute the plan.
export async function POST(request: Request) {
  if (!authorised(request.headers.get("authorization"))) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    event?: { type?: string; app_user_id?: string; original_app_user_id?: string; aliases?: string[] };
  } | null;
  const event = body?.event;
  if (!event) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (event.type === "TEST") return NextResponse.json({ ok: true });

  // The app logs in to RevenueCat with the Markwise account id.
  const ids = [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])].filter((x): x is string => !!x && UUID.test(x));
  const admin = createAdminClient();
  for (const id of new Set(ids)) {
    const { data: account } = await admin.from("accounts").select("id").eq("id", id).maybeSingle();
    if (!account) continue;
    try {
      await syncAccount(admin, account.id);
    } catch (e) {
      console.error("revenuecat sync failed", e);
      return NextResponse.json({ error: "sync failed" }, { status: 500 }); // RevenueCat retries
    }
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: true, ignored: true });
}
