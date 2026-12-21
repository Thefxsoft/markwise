import { NextResponse } from "next/server";
import { route } from "@/lib/api/session";
import { exportAccount } from "@/lib/services/privacy";

// Export my data: one JSON file with everything held about the account.
export const GET = route(["parent", "adult"], async ({ supabase, user }) => {
  const data = await exportAccount(user.id);
  await supabase.rpc("log_audit", { p_action: "export_data", p_table: "accounts", p_row_id: user.id });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="markwise-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
