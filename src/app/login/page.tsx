"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1C6.22 6.87 8.87 4.76 12 4.76z"
      />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const nextPath = (() => {
    if (
      !nextParam ||
      !nextParam.startsWith("/") ||
      nextParam.startsWith("//") ||
      nextParam.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(nextParam)
    ) {
      return "/today";
    }
    try {
      const parsed = new URL(nextParam, "http://localhost");
      if (parsed.origin !== "http://localhost" || parsed.pathname.startsWith("//")) {
        return "/today";
      }
      return `${parsed.pathname}${parsed.search}`;
    } catch {
      return "/today";
    }
  })();

  const queryError = searchParams.get("error");
  const queryReason = searchParams.get("reason");
  const initialError =
    queryError === "unauthorized_email"
      ? "Signed-in Google account is not the authorized owner account."
      : queryError === "auth_callback_failed"
        ? "Google authentication callback could not be completed. Verify OAuth provider setup."
        : queryReason === "session_timeout"
          ? "Session verification timed out. Please sign in again."
          : queryReason === "session_expired"
            ? "Your session expired or was signed out. Please sign in again."
            : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const supabaseEnabled = isSupabaseConfigured();

  // Reuse an active or silently refreshed persistent Supabase session automatically
  useEffect(() => {
    if (!supabaseEnabled || queryError || queryReason) return;
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (!cancelled && data.user?.email) {
        router.replace(nextPath);
        router.refresh();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [supabaseEnabled, queryError, queryReason, nextPath, router]);

  async function handleGoogleLogin() {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      router.push(nextPath);
      return;
    }
    setGoogleLoading(true);
    setError(null);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });
    if (oauthErr) {
      setGoogleLoading(false);
      setError(
        oauthErr.message.toLowerCase().includes("provider")
          ? "Google provider is not enabled in Supabase Auth yet. Check Setup steps or use owner email below."
          : oauthErr.message
      );
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      router.push(nextPath);
      return;
    }
    setLoading(true);
    setError(null);
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (authErr) {
      setError(authErr.message);
      return;
    }
    router.push(nextPath);
    router.refresh();
  }

  async function handleResetPassword() {
    const supabase = createBrowserSupabaseClient();
    if (!supabase || !email) {
      setError("Enter your owner email first.");
      return;
    }
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
    });
    if (resetErr) setError(resetErr.message);
    else setInfo("Password reset link sent.");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-desk-bg p-4">
      <div className="glass-panel w-full max-w-md p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3 border-b border-desk-border pb-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-desk-amber-soft text-desk-amber">
            <Lock className="h-4 w-4" strokeWidth={1.5} />
          </span>
          <div>
            <h1 className="text-base font-semibold text-desk-ink">Sign in</h1>
            <p className="text-xs text-desk-secondary">Owner workspace · Subha&apos;s Study Hub</p>
          </div>
        </div>

        {!supabaseEnabled ? (
          <div className="space-y-4 text-xs text-desk-secondary">
            <p>Local mode active (Supabase credentials omitted).</p>
            <Link
              href="/today"
              className="btn-press inline-flex h-10 items-center rounded-[10px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
            >
              Open Today
            </Link>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleLogin}
              className="btn-press flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border border-desk-border-strong bg-desk-elevated px-4 text-sm font-medium text-desk-ink shadow-sm hover:border-desk-amber disabled:opacity-50"
            >
              <GoogleGlyph />
              <span>{googleLoading ? "Redirecting to Google…" : "Continue with Google"}</span>
            </button>

            {error && (
              <div className="rounded-[10px] border border-desk-danger/35 bg-desk-danger-soft px-3 py-2 text-desk-danger">
                {error}
              </div>
            )}
            {info && (
              <div className="rounded-[10px] border border-desk-emerald/35 bg-desk-emerald-soft px-3 py-2 text-desk-emerald">
                {info}
              </div>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setShowEmailForm((v) => !v)}
                className="text-desk-mute hover:text-desk-ink"
              >
                {showEmailForm ? "Hide email sign-in" : "Use owner email & password"}
              </button>
            </div>

            {showEmailForm && (
              <form onSubmit={handleLogin} className="space-y-3 border-t border-desk-border pt-4">
                <div>
                  <label htmlFor="owner-email" className="mb-1 block text-desk-secondary">
                    Email
                  </label>
                  <input
                    id="owner-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-desk-border bg-desk-elevated px-3 text-sm text-desk-ink"
                  />
                </div>

                <div>
                  <label htmlFor="owner-pass" className="mb-1 block text-desk-secondary">
                    Password
                  </label>
                  <input
                    id="owner-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-desk-border bg-desk-elevated px-3 text-sm text-desk-ink"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    className="text-desk-secondary hover:text-desk-ink"
                  >
                    Reset password
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-press h-9 rounded-[10px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink disabled:opacity-50"
                  >
                    {loading ? "Signing in…" : "Sign in"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-desk-bg p-4 text-xs text-desk-mute">
          Loading…
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
