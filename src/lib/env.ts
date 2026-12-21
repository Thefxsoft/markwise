// Public values are safe in the browser. Secrets are read only in server code.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Version of the terms, privacy notice and declarations shown at sign-up.
// Bump it when a solicitor-reviewed version is published.
export const LEGAL_VERSION = "draft-2026-12-21";
