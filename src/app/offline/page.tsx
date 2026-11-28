"use client";

import React from "react";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-desk-bg p-4">
      <div className="logbook-panel max-w-md p-6 sm:p-7 text-center space-y-4">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[8px] border border-desk-border-strong bg-desk-elevated text-desk-amber">
          <WifiOff className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <h1 className="text-lg font-medium text-desk-ink">
          You are offline
        </h1>
        <p className="text-xs leading-relaxed text-desk-secondary">
          Subha&apos;s Study Hub could not reach the network for this page. Cached dashboard views and your local study cache remain available once you reconnect or open a previously visited route.
        </p>
        <div className="flex justify-center pt-1">
          <Link
            href="/dashboard"
            className="btn-press inline-flex h-10 items-center rounded-[8px] bg-desk-btn-primary px-4 text-xs font-medium text-desk-btn-primary-ink"
          >
            Return to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
