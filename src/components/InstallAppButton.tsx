"use client";

import React, { useEffect, useState } from "react";
import { Download, Check } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (isInstalled) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-emerald">
        <Check className="h-4 w-4" strokeWidth={1.5} />
        Installed
      </span>
    );
  }

  async function handleInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowHint((v) => !v);
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={handleInstall}
        className={
          compact
            ? "btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-border-strong"
            : "btn-press inline-flex h-10 items-center gap-2 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-4 text-sm font-medium text-desk-ink hover:border-desk-amber"
        }
        title="Install Subha's Study Hub as a standalone desktop or mobile app"
      >
        <Download className="h-4 w-4 text-desk-secondary" strokeWidth={1.5} />
        <span>Install app</span>
      </button>

      {showHint && (
        <div
          role="dialog"
          aria-label="Install instructions"
          className="logbook-card absolute right-0 z-50 mt-2 w-72 p-4 text-xs text-desk-ink shadow-lg"
        >
          <p className="font-medium text-desk-ink">Install Subha&apos;s Study Hub</p>
          <p className="mt-1.5 leading-relaxed text-desk-secondary">
            In Edge or Chrome on Windows, click the install icon in the address bar (or menu &rarr; Apps &rarr; Install this site as an app). On iOS Safari, tap Share &rarr; Add to Home Screen.
          </p>
        </div>
      )}
    </div>
  );
}
