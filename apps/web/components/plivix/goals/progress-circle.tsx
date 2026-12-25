/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { percentOf } from "./use-goals";

/** How far a goal is, as a ring in its color with the number in it */
export function ProgressCircle({ progress, color, size = 64 }: { progress: number; color: string; size?: number }) {
  return (
    <div
      role="img"
      aria-label={`${percentOf(progress)}% done`}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="20" cy="20" r="17" fill="none" strokeWidth="4" className="stroke-(--bg-layer-3)" />
        {progress > 0 && (
          <circle
            cx="20"
            cy="20"
            r="17"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${progress * 100} 100`}
            stroke={color}
          />
        )}
      </svg>
      <span className="text-primary tabular-nums" style={{ fontSize: size / 4.5, fontWeight: 600 }}>
        {percentOf(progress)}%
      </span>
    </div>
  );
}
