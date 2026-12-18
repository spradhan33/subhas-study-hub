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

const MIDDLEWARE_AUTH_TIMEOUT_MS = 3200;

function decodeBase64Url(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    return atob(padded);
  } catch {
    return null;
  }
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token") && c.value.length > 10);
}

/**
 * Reads email & expiration from the local @supabase/ssr session cookie strictly
 * to reject obviously expired sessions early (fail-closed). Never used to grant access.
 */
function isLocalCookieExpired(request: NextRequest): boolean {
  const cookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  if (cookies.length === 0) return true;

  const grouped = new Map<string, { idx: number; val: string }[]>();
  for (const c of cookies) {
    const m = c.name.match(/^(sb-[^.]*-auth-token)(?:\.(\d+))?$/);
    if (!m) continue;
    const base = m[1];
    const idx = m[2] ? Number(m[2]) : 0;
    const list = grouped.get(base) ?? [];
    list.push({ idx, val: c.value });
    grouped.set(base, list);
  }

  for (const parts of grouped.values()) {
    const raw = parts
      .sort((a, b) => a.idx - b.idx)
      .map((p) => p.val)
      .join("");
    if (!raw) continue;

    let jsonText = raw;
    if (raw.startsWith("base64-")) {
      const decoded = decodeBase64Url(raw.slice(7));
      if (!decoded) continue;
      jsonText = decoded;
    }

    try {
      const parsed = JSON.parse(jsonText) as {
        access_token?: string;
        expires_at?: number;
      };
      const token = parsed.access_token;
      if (!token) continue;
      const jwtParts = token.split(".");
      let exp = typeof parsed.expires_at === "number" ? parsed.expires_at : null;

      if (jwtParts.length === 3) {
        const payloadText = decodeBase64Url(jwtParts[1]);
        if (payloadText) {
          const payload = JSON.parse(payloadText) as { exp?: number };
          if (typeof payload.exp === "number") exp = payload.exp;
        }
      }

      if (typeof exp === "number" && exp <= Math.floor(Date.now() / 1000) - 30) {
        return true;
      }
      return false;
    } catch {
      continue;
    }
  }

  return false;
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

  // Fast-path unauthenticated or expired-cookie requests without network roundtrips (fail-closed)
  if (!hasSupabaseAuthCookie(request) || isLocalCookieExpired(request)) {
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
