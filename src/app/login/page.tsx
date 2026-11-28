"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabaseEnabled = isSupabaseConfigured();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      router.push("/dashboard");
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
    router.push("/dashboard");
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
    else setInfo("Password reset link sent to your owner email.");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-desk-bg p-4">
      <div className="logbook-panel w-full max-w-md p-6 sm:p-7 space-y-6">
        <div className="flex items-center gap-3 border-b border-desk-border pb-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-desk-border-strong bg-desk-elevated">
            <Lock className="h-4 w-4 text-desk-amber" strokeWidth={1.5} />
          </span>
          <div>
            <h1 className="text-base font-medium text-desk-ink">
              Subha&apos;s Study Hub
            </h1>
            <p className="text-xs text-desk-secondary">
              Private owner access · Public registration disabled
            </p>
          </div>
        </div>

        {!supabaseEnabled ? (
          <div className="space-y-4 text-xs text-desk-secondary">
            <p className="leading-relaxed">
              Running in Local Persistent Mode because Supabase credentials are not configured in this environment.
            </p>
            <Link
              href="/dashboard"
              className="btn-press inline-flex h-10 items-center rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
            >
              Open my dashboard
            </Link>
          </div>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4 text-xs">
            <div>
              <label htmlFor="owner-email" className="mb-1.5 block text-desk-secondary">
                Owner email
              </label>
              <input
                id="owner-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-sm text-desk-ink"
              />
            </div>

            <div>
              <label htmlFor="owner-pass" className="mb-1.5 block text-desk-secondary">
                Password
              </label>
              <input
                id="owner-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-sm text-desk-ink"
              />
            </div>

            {error && <p className="text-desk-danger">{error}</p>}
            {info && <p className="text-desk-emerald">{info}</p>}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleResetPassword}
                className="text-desk-secondary hover:text-desk-ink"
              >
                Forgot password?
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-press h-10 rounded-[8px] bg-desk-btn-primary px-5 font-medium text-desk-btn-primary-ink disabled:opacity-50"
              >
                {loading ? "Signing in…" : "Sign in"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
