"use client";

import React from "react";
import Link from "next/link";

export interface ProductiveDayCellProps {
  dayNumber: number | null;
  date: string;
  completionPct: number;
  isToday?: boolean;
  isSelected?: boolean;
  isExamBreak?: boolean;
  isMissed?: boolean;
  href?: string;
  onClick?: () => void;
  size?: "sm" | "md" | "lg";
  title?: string;
}

/**
 * Signature Graph-paper Cell:
 * Fills upward from the bottom edge according to task completion (0–100%).
 * Shows EX for exam break and MS for missed days.
 */
export function ProductiveDayCell({
  dayNumber,
  date,
  completionPct,
  isToday = false,
  isSelected = false,
  isExamBreak = false,
  isMissed = false,
  href,
  onClick,
  size = "md",
  title,
}: ProductiveDayCellProps) {
  const clamped = Math.max(0, Math.min(100, completionPct));

  const sizeClass =
    size === "sm"
      ? "w-7 h-7 text-[11px]"
      : size === "lg"
        ? "w-11 h-11 text-xs"
        : "w-8 h-8 text-[11px]";

  const baseTooltip =
    title ??
    (isExamBreak
      ? `${date} — College examination break`
      : isMissed
        ? `${date} — Missed day (shifted)`
        : `Day ${dayNumber ?? "?"} (${date}) — ${clamped}% completed`);

  if (isExamBreak) {
    return (
      <div
        title={baseTooltip}
        aria-label={baseTooltip}
        className={`${sizeClass} relative flex items-center justify-center rounded-[6px] border border-desk-border-strong bg-exam-hatch text-desk-mute font-mono-num select-none`}
      >
        <span className="text-[9px]">EX</span>
      </div>
    );
  }

  if (isMissed) {
    return (
      <div
        title={baseTooltip}
        aria-label={baseTooltip}
        className={`${sizeClass} relative flex items-center justify-center rounded-[6px] border border-desk-danger/35 bg-desk-danger-soft text-desk-danger font-mono-num select-none`}
      >
        <span className="text-[9px]">MS</span>
      </div>
    );
  }

  const fillColor =
    clamped === 100
      ? "bg-desk-emerald/85"
      : clamped > 0
        ? "bg-desk-amber/85"
        : "bg-transparent";

  const content = (
    <div
      className={`${sizeClass} btn-press relative overflow-hidden rounded-[6px] border bg-desk-surface bg-graph-cell font-mono-num ${
        isSelected
          ? "border-desk-amber ring-1 ring-desk-amber"
          : isToday
            ? "border-desk-amber ring-1 ring-desk-amber/40"
            : "border-desk-border hover:border-desk-border-strong"
      }`}
      title={baseTooltip}
      aria-label={baseTooltip}
    >
      <div
        className={`absolute inset-x-0 bottom-0 transition-[height] duration-300 ease-unslop ${fillColor}`}
        style={{ height: `${clamped}%` }}
      />
      <span
        className={`relative z-10 flex h-full w-full items-center justify-center font-medium ${
          clamped >= 60 ? "text-white" : "text-desk-ink"
        }`}
      >
        {dayNumber ?? ""}
      </span>
      {isToday && (
        <span
          className="absolute right-1 top-1 z-20 h-1.5 w-1.5 rounded-full bg-desk-amber"
          aria-hidden="true"
        />
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-block rounded-[4px]">
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-block rounded-[4px] border-0 bg-transparent p-0"
      >
        {content}
      </button>
    );
  }
  return content;
}
