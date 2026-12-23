import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import {
  getOwnerEmail,
  getSupabasePublicKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/offline",
  "/auth/callback",
  "/manifest.webmanifest",
  "/sw.js",
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/api/health",
];

const MIDDLEWARE_AUTH_TIMEOUT_MS = 5000;

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token") && c.value.length > 10);
}

function buildUnauthorizedResponse(request: NextRequest, pathname: string, reason?: string) {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const safeNext =
    pathname.startsWith("/") && !pathname.startsWith("//") && !pathname.includes("\\")
      ? pathname
      : "/today";
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", safeNext);
  if (reason) loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons/") ||
    PUBLIC_PATHS.includes(pathname)
  ) {
    return NextResponse.next();
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  // Fast-path unauthenticated requests before creating Supabase client or making network calls.
  // Note: when an auth cookie exists, always let supabase.auth.getUser() run so expired 1h access tokens
  // are automatically refreshed via Supabase's persistent refresh_token cookie without forcing re-login.
  if (!hasSupabaseAuthCookie(request)) {
    return buildUnauthorizedResponse(request, pathname);
  }

  const ownerEmail = getOwnerEmail();

  let response = NextResponse.next({ request });

  const timedFetch: typeof fetch = async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MIDDLEWARE_AUTH_TIMEOUT_MS);
    const parentSignal = init?.signal;
    const onParentAbort = () => controller.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        parentSignal.addEventListener("abort", onParentAbort, { once: true });
      }
    }
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    }
  };

  const supabase = createServerClient(
    getSupabaseUrl(),
    getSupabasePublicKey(),
    {
      global: { fetch: timedFetch },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error && (error.name === "AbortError" || error.message?.toLowerCase().includes("timeout"))) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Authentication service timed out. Please retry." },
          { status: 503 }
        );
      }
      return buildUnauthorizedResponse(request, pathname, "session_timeout");
    }

    const userEmail = user?.email?.trim().toLowerCase() ?? "";
    const isAuthorized =
      Boolean(user) && Boolean(userEmail) && (!ownerEmail || userEmail === ownerEmail);

    if (!isAuthorized) {
      return buildUnauthorizedResponse(request, pathname);
    }

    return response;
  } catch {
    // Fail closed without allowing Edge 504 MIDDLEWARE_INVOCATION_TIMEOUT
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication check timed out. Please retry." },
        { status: 503 }
      );
    }
    return buildUnauthorizedResponse(request, pathname, "session_timeout");
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
