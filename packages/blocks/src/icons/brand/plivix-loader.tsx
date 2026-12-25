/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ComponentPropsWithoutRef, CSSProperties } from "react";

type Point = readonly [x: number, y: number];

/** The three shapes of the logo, exactly as in the brand file. Each starts at its top left corner. */
const PARTS: readonly (readonly [name: string, corners: readonly Point[]])[] = [
  [
    "stem",
    [
      [708, 692],
      [1060, 901],
      [1060, 1624],
      [708, 1416],
    ],
  ],
  [
    "cap",
    [
      [936, 424],
      [1342, 658],
      [1342, 948],
      [936, 718],
    ],
  ],
  [
    "tail",
    [
      [1102, 1059],
      [1342, 948],
      [1342, 1309],
      [1102, 1171],
    ],
  ],
];

const CENTER: Point = [1025, 1024];
const DEPTH = 150;

/** 100 units of the drawing are 1em. */
const em = (units: number) => `${(units / 100).toFixed(3)}em`;

/** The logo is drawn in isometric view. This undoes that view and gives a corner's place on its wall. */
function toWall([x, y]: Point): Point {
  const right = x - CENTER[0];
  const down = y - CENTER[1];
  return [right * Math.SQRT2, (down - right / Math.sqrt(3)) / Math.sqrt(2 / 3)];
}

function buildSlab(corners: readonly Point[]) {
  const wall = corners.map(toWall);
  const xs = wall.map(([x]) => x);
  const ys = wall.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const outline = wall
    .map(([x, y]) => `${(((x - left) / width) * 100).toFixed(2)}% ${(((y - top) / height) * 100).toFixed(2)}%`)
    .join(", ");

  const face: CSSProperties = {
    left: em(left),
    top: em(top),
    width: em(width),
    height: em(height),
    clipPath: `polygon(${outline})`,
  };
  const sides = wall.map(([x, y], index): CSSProperties => {
    const [nextX, nextY] = wall[(index + 1) % wall.length];
    const angle = (Math.atan2(nextY - y, nextX - x) * 180) / Math.PI;
    return {
      width: em(Math.hypot(nextX - x, nextY - y)),
      transform: `translate3d(${em(x)}, ${em(y)}, ${em(-DEPTH / 2)}) rotateZ(${angle.toFixed(2)}deg) rotateX(90deg)`,
    };
  });
  return { face, sides };
}

const SLABS = PARTS.map(([name, corners]) => ({ name, slab: buildSlab(corners) }));

/** When the turn now on screen began, and when a loader was last on screen (ms, document timeline). */
let turnStart: number | null = null;
let lastSeen = Number.NEGATIVE_INFINITY;

const now = () => Number(document.timeline?.currentTime ?? 0);

/**
 * An app often swaps one loading state for the next. Without this, each new loader would start its
 * turn again and the logo would jump. A loader that follows another within a second carries on from
 * the same point; any other starts from the resting logo.
 */
function keepTurning(element: HTMLSpanElement | null) {
  if (!element) return;
  const animations = element.getAnimations?.({ subtree: true }) ?? [];
  if (animations.length === 0) return;

  if (turnStart === null || now() - lastSeen > 1000) {
    const running = animations[0].startTime;
    turnStart = running === null ? now() : Number(running);
  }
  for (const animation of animations) animation.startTime = turnStart;
  lastSeen = Number.POSITIVE_INFINITY;

  return () => {
    lastSeen = now();
  };
}

export type PlivixLoaderProps = Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  /** What screen readers say. Pass a translated text. */
  label?: string;
};

/**
 * The Plivix logo as three 3D slabs that fly apart, whirl round and click back together, for loading
 * states. Set the size with a height class (h-8 to h-60); the width follows. Leave about half its height
 * free around it. People who prefer reduced motion see the still logo. Needs plivix-loader.css.
 */
export function PlivixLoader({ className, label = "Loading", ...props }: PlivixLoaderProps) {
  return (
    <span
      {...props}
      ref={keepTurning}
      role="status"
      aria-label={label}
      className={className ? `plivix-loader ${className}` : "plivix-loader"}
    >
      <span className="plivix-loader-shadow" />
      <span className="plivix-loader-scene">
        {SLABS.map(({ name, slab }) => (
          <span key={name} className={`plivix-loader-part plivix-loader-${name}`}>
            <span className="plivix-loader-slab">
              <span className="plivix-loader-front" style={slab.face} />
              <span className="plivix-loader-back" style={slab.face} />
              {slab.sides.map((side) => (
                <span key={side.transform} className="plivix-loader-side" style={side} />
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}
