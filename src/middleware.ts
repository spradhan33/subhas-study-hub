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

interface LocalCookieSession {
  email: string | null;
  exp: number | null;
}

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
 * Reads email & expiration from the local @supabase/ssr session cookie without
 * performing network calls. Used to fast-path Next.js RSC prefetches and avoid
 * Edge 504 timeouts if Supabase Auth stalls transiently.
 */
function readLocalCookieSession(request: NextRequest): LocalCookieSession | null {
  const cookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  if (cookies.length === 0) return null;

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
        user?: { email?: string };
      };
      const token = parsed.access_token;
      if (!token) continue;
      const jwtParts = token.split(".");
      let email = parsed.user?.email?.toLowerCase() ?? null;
      let exp = typeof parsed.expires_at === "number" ? parsed.expires_at : null;

      if (jwtParts.length === 3) {
        const payloadText = decodeBase64Url(jwtParts[1]);
        if (payloadText) {
          const payload = JSON.parse(payloadText) as { email?: string; exp?: number };
          if (payload.email) email = payload.email.toLowerCase();
          if (typeof payload.exp === "number") exp = payload.exp;
        }
      }

      return { email, exp };
    } catch {
      continue;
    }
  }

  return null;
}

function isLocalSessionLikelyValid(
  session: LocalCookieSession | null,
  ownerEmail: string | null
): boolean {
  if (!session || !session.exp) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.exp <= nowSec - 30) return false;
  if (ownerEmail && session.email !== ownerEmail) return false;
  return Boolean(session.email);
}

function buildUnauthorizedResponse(request: NextRequest, pathname: string, reason?: string) {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.searchParams.set("next", pathname);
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

  // Fast-path unauthenticated requests before creating Supabase client or making network calls
  if (!hasSupabaseAuthCookie(request)) {
    return buildUnauthorizedResponse(request, pathname);
  }

  const ownerEmail = getOwnerEmail();
  const localSession = readLocalCookieSession(request);
  const isPrefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch";

  // Do not hit remote Supabase Auth for speculative sidebar Link prefetches
  if (isPrefetch && !pathname.startsWith("/api/")) {
    if (isLocalSessionLikelyValid(localSession, ownerEmail)) {
      return NextResponse.next();
    }
    return buildUnauthorizedResponse(request, pathname);
  }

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
      if (!pathname.startsWith("/api/") && isLocalSessionLikelyValid(localSession, ownerEmail)) {
        return response;
      }
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Authentication service timed out. Please retry." },
          { status: 503 }
        );
      }
    }

    const isAuthorized =
      Boolean(user) && (!ownerEmail || user?.email?.toLowerCase() === ownerEmail);

    if (!isAuthorized) {
      return buildUnauthorizedResponse(request, pathname);
    }

    return response;
  } catch {
    // Never let Supabase network stalls escalate into a Vercel Edge 504 MIDDLEWARE_INVOCATION_TIMEOUT
    if (!pathname.startsWith("/api/") && isLocalSessionLikelyValid(localSession, ownerEmail)) {
      return response;
    }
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
