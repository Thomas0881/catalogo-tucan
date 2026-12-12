import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

// Landing for links in auth emails (sign-up confirmation, password recovery).
// Handles both the PKCE `code` that the default templates send and a
// `token_hash` from custom templates.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  // An OAuth provider (Google) sends `error` instead of a code when the user
  // cancels or the provider fails.
  const oauthError = searchParams.get("error");

  const supabase = await createClient();
  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) console.error("[auth] exchange", error.code, error.message);
    ok = !error;
  } else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (oauthError && oauthError !== "access_denied") {
    console.error("[auth] oauth", oauthError, searchParams.get("error_description"));
  }

  const url = request.nextUrl.clone();
  url.search = "";
  url.pathname = ok ? next : "/login";
  if (!ok) url.searchParams.set("error", oauthError === "access_denied" ? "cancelado" : oauthError ? "oauth" : "enlace");
  return NextResponse.redirect(url);
}
