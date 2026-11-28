export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
}

/**
 * Resolves the public Supabase client key, preferring the current
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY convention with NEXT_PUBLIC_SUPABASE_ANON_KEY
 * as a backward-compatible fallback. Never accepts a secret key (`sb_secret_*`).
 */
export function getSupabasePublicKey(): string {
  const publishable =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const chosen = publishable || anon;
  if (chosen.startsWith("sb_secret_")) {
    return "";
  }
  return chosen;
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabasePublicKey();
  const isHttpUrl = url.startsWith("https://") || url.startsWith("http://");
  return Boolean(isHttpUrl && key.length >= 20);
}

export function getOwnerEmail(): string | null {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() || null;
}
