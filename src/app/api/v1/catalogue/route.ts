import { route } from "@/lib/api/session";
import { loadCatalogue } from "@/lib/catalogue";

// Live stages and courses, for sign-up and adding a child.
export const GET = route("any", async ({ supabase }) => loadCatalogue(supabase));
