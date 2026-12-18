import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getOwnerEmail } from "@/lib/supabase/config";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/today";
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return "/today";
  }
  try {
    const parsed = new URL(raw, "http://localhost");
    if (
      parsed.origin !== "http://localhost" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return "/today";
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return "/today";
  }
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const next = sanitizeNextPath(searchParams.get("next"));

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/login?error=auth_callback_failed&detail=${encodeURIComponent(oauthError)}`
    );
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        const ownerEmail = getOwnerEmail();
        const userEmail = data.user.email?.trim().toLowerCase() ?? "";
        if (!userEmail || (ownerEmail && userEmail !== ownerEmail)) {
          await supabase.auth.signOut();
          return NextResponse.redirect(`${origin}/login?error=unauthorized_email`);
        }
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
