import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-desk-bg px-4 py-12 text-desk-ink">
      <div className="logbook-panel w-full max-w-md space-y-5 p-7">
        <div className="flex items-center gap-2.5 font-mono-num text-xs text-desk-amber">
          <Compass className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>404 · Page not found</span>
        </div>

        <h1 className="text-2xl font-medium tracking-[-0.015em] text-desk-ink">
          This logbook entry does not exist
        </h1>

        <p className="text-sm leading-relaxed text-desk-secondary">
          The route you opened is outside Subha&apos;s Study Hub. Return to your workspace to continue today&apos;s plan or spaced revisions.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/dashboard"
            className="btn-press inline-flex h-10 items-center gap-2 rounded-[8px] bg-desk-btn-primary px-4 text-xs font-medium text-desk-btn-primary-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Go to overview</span>
          </Link>
          <Link
            href="/"
            className="btn-press inline-flex h-10 items-center rounded-[8px] border border-desk-border-strong bg-desk-elevated px-4 text-xs font-medium text-desk-ink hover:border-desk-amber"
          >
            Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
