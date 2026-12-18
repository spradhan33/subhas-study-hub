"use client";

import React, { useState } from "react";

export interface TrendPoint {
  label: string;
  value: number;
  secondary?: number;
}

/**
 * Clean frosted line/area chart matching the user's reference visuals:
 * - Soft horizontal hairlines, warm coral-amber line, subtle translucent area wash
 * - Point value tags when sparse, interactive glass tooltip on hover
 * - Zero fake data points; shows quiet empty state when empty
 */
export function TrendLineChart({
  points,
  primaryLabel = "Value",
  secondaryLabel,
  height = 176,
  emptyLabel = "No recorded data yet",
  showPointValues = false,
  unit = "",
}: {
  points: TrendPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
  emptyLabel?: string;
  showPointValues?: boolean;
  unit?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-[12px] border border-desk-border bg-desk-elevated/40 text-xs text-desk-mute">
        {emptyLabel}
      </div>
    );
  }

  const W = 560;
  const H = height;
  const padL = 34;
  const padR = 16;
  const padT = 22;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = points.flatMap((p) =>
    typeof p.secondary === "number" ? [p.value, p.secondary] : [p.value]
  );
  const rawMax = Math.max(1, ...allVals);
  const yMax =
    unit === "%"
      ? rawMax <= 10
        ? 100
        : Math.min(100, Math.ceil(rawMax * 1.15))
      : Math.ceil(rawMax * 1.15);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
    const y = padT + plotH - (p.value / yMax) * plotH;
    const y2 =
      typeof p.secondary === "number"
        ? padT + plotH - (p.secondary / yMax) * plotH
        : null;
    return { x, y, y2, ...p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const secondaryCoords = coords.filter((c) => c.y2 !== null);
  const secondaryPath =
    secondaryCoords.length >= 2
      ? secondaryCoords
          .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y2!.toFixed(1)}`)
          .join(" ")
      : "";

  const ticks = [0, Math.round(yMax / 2), yMax];
  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;
  const labelStride = points.length > 10 ? Math.ceil(points.length / 6) : 1;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label={primaryLabel}
      >
        <defs>
          <linearGradient id="glass-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--amber)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--amber)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {ticks.map((t) => {
          const ty = padT + plotH - (t / yMax) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={ty}
                x2={W - padR}
                y2={ty}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={ty + 3}
                textAnchor="end"
                className="fill-desk-mute font-mono text-[10px]"
              >
                {t}
                {unit}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#glass-trend-fill)" />}

        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke="var(--emerald)"
            strokeOpacity="0.65"
            strokeWidth={1.75}
            strokeDasharray="4 3"
          />
        )}

        <path
          d={linePath}
          fill="none"
          stroke="var(--amber)"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {hovered && (
          <line
            x1={hovered.x}
            y1={padT}
            x2={hovered.x}
            y2={padT + plotH}
            stroke="var(--border-strong)"
            strokeDasharray="2 2"
          />
        )}

        {coords.map((c, idx) => (
          <g key={`${c.label}-${idx}`}>
            {idx % labelStride === 0 && (
              <text
                x={c.x}
                y={H - 6}
                textAnchor="middle"
                className="fill-desk-mute font-mono text-[10px]"
              >
                {c.label}
              </text>
            )}
            {(showPointValues || points.length <= 8) && (
              <text
                x={c.x}
                y={Math.max(12, c.y - 8)}
                textAnchor="middle"
                className="fill-desk-ink font-mono text-[10px] font-medium"
              >
                {c.value}
                {unit}
              </text>
            )}
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIdx === idx ? 4.5 : 3}
              fill="var(--surface)"
              stroke="var(--amber)"
              strokeWidth={2}
            />
            <rect
              x={c.x - Math.max(12, plotW / Math.max(2, points.length) / 2)}
              y={padT}
              width={Math.max(24, plotW / Math.max(1, points.length))}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      {hovered && (
        <div className="glass-pill pointer-events-none absolute right-2 top-1 z-10 px-2.5 py-1.5 font-mono-num text-[11px] shadow-sm">
          <div className="font-medium text-desk-ink">{hovered.label}</div>
          <div className="text-desk-amber">
            {primaryLabel}: {hovered.value}
            {unit}
          </div>
          {secondaryLabel && typeof hovered.secondary === "number" && (
            <div className="text-desk-emerald">
              {secondaryLabel}: {hovered.secondary}
              {unit}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface BarComparisonDatum {
  label: string;
  primary: number;
  secondary?: number;
}

/**
 * Paired vertical bar chart matching the clean coral & teal comparison bars
 * from the visual reference, with frosted interactive tooltip.
 */
export function ComparisonBarChart({
  data,
  primaryLabel = "Completed",
  secondaryLabel = "Planned",
  height = 176,
  unit = "",
}: {
  data: BarComparisonDatum[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
  unit?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-[12px] border border-desk-border bg-desk-elevated/40 text-xs text-desk-mute">
        No activity recorded
      </div>
    );
  }

  const W = 540;
  const H = height;
  const padL = 32;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) =>
      typeof d.secondary === "number" ? [d.primary, d.secondary] : [d.primary]
    )
  );

  const slotW = plotW / data.length;
  const hasSecondary = data.some((d) => typeof d.secondary === "number");
  const barW = Math.min(18, Math.max(6, (slotW * (hasSecondary ? 0.34 : 0.56))));

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative w-full">
      {hasSecondary && (
        <div className="mb-1.5 flex items-center gap-3 font-mono-num text-[10px] text-desk-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-desk-amber" aria-hidden="true" />
            <span>{primaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-desk-emerald/45" aria-hidden="true" />
            <span>{secondaryLabel}</span>
          </span>
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label={primaryLabel}
      >
        {[0, Math.round(maxVal / 2), maxVal].map((t) => {
          const ty = padT + plotH - (t / maxVal) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={ty}
                x2={W - padR}
                y2={ty}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={ty + 3}
                textAnchor="end"
                className="fill-desk-mute font-mono text-[10px]"
              >
                {t}
                {unit}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const h1 = d.primary > 0 ? Math.max(2, (d.primary / maxVal) * plotH) : 0;
          const y1 = padT + plotH - h1;

          const h2 =
            typeof d.secondary === "number" && d.secondary > 0
              ? Math.max(2, (d.secondary / maxVal) * plotH)
              : 0;
          const y2 = padT + plotH - h2;

          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {typeof d.secondary === "number" && (
                <rect
                  x={cx - barW - 1.5}
                  y={y2}
                  width={barW}
                  height={h2}
                  rx={3}
                  fill="var(--emerald)"
                  fillOpacity={hoverIdx === idx ? 0.6 : 0.32}
                />
              )}
              <rect
                x={typeof d.secondary === "number" ? cx + 1.5 : cx - barW / 2}
                y={y1}
                width={barW}
                height={h1}
                rx={3}
                fill="var(--amber)"
                fillOpacity={hoverIdx === idx ? 1 : 0.92}
              />
              <text
                x={cx}
                y={H - 6}
                textAnchor="middle"
                className="fill-desk-mute font-mono text-[10px]"
              >
                {d.label}
              </text>
              <rect
                x={padL + idx * slotW}
                y={padT}
                width={slotW}
                height={plotH}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="glass-pill pointer-events-none absolute right-2 top-1 z-10 px-2.5 py-1.5 font-mono-num text-[11px] shadow-sm">
          <div className="font-medium text-desk-ink">{hovered.label}</div>
          <div className="text-desk-amber">
            {primaryLabel}: {hovered.primary}
            {unit}
          </div>
          {typeof hovered.secondary === "number" && (
            <div className="text-desk-emerald">
              {secondaryLabel}: {hovered.secondary}
              {unit}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Semi-circle radial progress gauge inspired by reference #3.
 */
export function SemiRadialGauge({
  pct,
  label,
  sublabel,
  tone = "amber",
}: {
  pct: number;
  label: string;
  sublabel?: string;
  tone?: "amber" | "emerald";
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 64;
  const cx = 80;
  const cy = 78;
  const semiLen = Math.PI * r;
  const strokeDashoffset = semiLen * (1 - clamped / 100);
  const strokeColor = tone === "emerald" ? "var(--emerald)" : "var(--amber)";

  return (
    <div className="flex flex-col items-center justify-center">
      <svg viewBox="0 0 160 92" className="w-40 overflow-visible" role="img" aria-label={`${label}: ${clamped}%`}>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={14}
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={semiLen}
          strokeDashoffset={strokeDashoffset}
        />
        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          className="fill-desk-ink font-mono text-[24px] font-semibold"
        >
          {clamped}%
        </text>
      </svg>
      <div className="text-xs font-medium text-desk-ink">{label}</div>
      {sublabel && <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">{sublabel}</div>}
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: DonutSegment[];
  centerValue: string | number;
  centerLabel: string;
}) {
  const total = Math.max(
    1,
    segments.reduce((s, x) => s + x.value, 0)
  );
  const radius = 44;
  const circ = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 112 112" className="h-28 w-28 -rotate-90" role="img" aria-label={centerLabel}>
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth="12"
          />
          {segments.map((seg) => {
            const len = (seg.value / total) * circ;
            const el = (
              <circle
                key={seg.label}
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="12"
                strokeDasharray={`${len} ${circ - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-num text-base font-semibold text-desk-ink">
            {centerValue}
          </span>
          <span className="text-[10px] text-desk-mute">{centerLabel}</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5 text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 text-desk-secondary">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate">{seg.label}</span>
            </span>
            <span className="font-mono-num text-desk-ink">{seg.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
