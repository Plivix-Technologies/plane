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
  const cast: CSSProperties = { left: em(left - 40), width: em(width + 80) };
  return { face, sides, cast };
}

const SLABS = PARTS.map(([name, corners]) => ({ name, slab: buildSlab(corners) }));

const BALL_POINTS = 24;
const BALL_RADIUS = 118;
const BALL_BOX = 1000;
const GROUND = 400;
const JUMP = 360;

const toClipPath = (points: readonly Point[]) =>
  `polygon(${points
    .map(([x, y]) => `${((x / BALL_BOX + 0.5) * 100).toFixed(1)}% ${((y / BALL_BOX + 0.5) * 100).toFixed(1)}%`)
    .join(", ")})`;

/** A part's outline and a circle with the same number of points, so that one can turn into the other. */
function buildBall(corners: readonly Point[], index: number) {
  const middle = corners.reduce<Point>(([x, y], corner) => [x + corner[0] / 4, y + corner[1] / 4], [0, 0]);
  const perSide = BALL_POINTS / corners.length;
  const outline = corners.flatMap(([x, y], side): Point[] => {
    const [nextX, nextY] = corners[(side + 1) % corners.length];
    return Array.from({ length: perSide }, (_, step): Point => {
      const share = step / perSide;
      return [x + (nextX - x) * share - middle[0], y + (nextY - y) * share - middle[1]];
    });
  });
  const start = Math.atan2(outline[0][1], outline[0][0]);
  const circle = outline.map((_, step): Point => {
    const angle = start + (step / BALL_POINTS) * 2 * Math.PI;
    return [Math.cos(angle) * BALL_RADIUS, Math.sin(angle) * BALL_RADIUS];
  });

  const right = middle[0] - CENTER[0];
  const down = middle[1] - CENTER[1];
  const column = (index - 1) * 300;
  const delay = `${index * 0.1}s`;
  const ball = {
    left: em(right - BALL_BOX / 2),
    top: em(down - BALL_BOX / 2),
    "--ground": `${em(column - right)}, ${em(GROUND - down)}`,
    "--air": `${em(column - right)}, ${em(GROUND - JUMP - down)}`,
    "--flat": toClipPath(outline),
    "--ball": toClipPath(circle),
    "--ball-color": `var(--plivix-loader-${["back", "front", "end"][index]})`,
    "--delay": delay,
  } as CSSProperties;
  const touch = { left: em(column - 125), "--delay": delay } as CSSProperties;
  return { ball, touch };
}

const BALLS = PARTS.map(([name, corners], index) => ({ name, ...buildBall(corners, index) }));

/** The blueprint: a long line through every edge of the logo, and a dot on every corner. */
const LINE_LENGTH = 2600;
const LINES = PARTS.flatMap(([, corners], part) =>
  corners.map(([x, y], index): CSSProperties => {
    const [nextX, nextY] = corners[(index + 1) % corners.length];
    const order = part * corners.length + index;
    const angle = (Math.atan2(nextY - y, nextX - x) * 180) / Math.PI + (order % 2 === 0 ? 0 : 180);
    const turn = (angle * Math.PI) / 180;
    return {
      left: em((x + nextX) / 2 - CENTER[0] - (Math.cos(turn) * LINE_LENGTH) / 2),
      top: em((y + nextY) / 2 - CENTER[1] - (Math.sin(turn) * LINE_LENGTH) / 2),
      transformOrigin: "0 0",
      "--angle": `${angle.toFixed(2)}deg`,
      "--delay": `${(order * 0.025).toFixed(3)}s`,
    } as CSSProperties;
  })
);
const DOTS = PARTS.flatMap(([, corners], part) =>
  corners.map(
    ([x, y], index) =>
      ({
        left: em(x - CENTER[0]),
        top: em(y - CENTER[1]),
        "--delay": `${((part * corners.length + index) * 0.02).toFixed(2)}s`,
      }) as CSSProperties
  )
);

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
 * The Plivix logo for loading states: its parts bounce as balls, land on a blueprint as the logo, then
 * whirl round in 3D. Set the size with a height class (h-14 to h-60); the width follows. Leave about its
 * own height free on every side. People who prefer reduced motion see the still logo. Needs
 * plivix-loader.css.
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
      <span className="plivix-loader-ring" />
      <span className="plivix-loader-flat">
        {LINES.map((line) => (
          <span key={`${line.left} ${line.top}`} className="plivix-loader-line" style={line} />
        ))}
        {BALLS.map(({ name, touch }) => (
          <span key={name} className="plivix-loader-touch" style={touch} />
        ))}
        {BALLS.map(({ name, ball }) => (
          <span key={name} className="plivix-loader-ball" style={ball}>
            <span>
              <span />
            </span>
          </span>
        ))}
        {DOTS.map((dot) => (
          <span key={`${dot.left} ${dot.top}`} className="plivix-loader-dot" style={dot} />
        ))}
      </span>
      <span className="plivix-loader-solid">
        <span className="plivix-loader-scene">
          {SLABS.map(({ name, slab }) => (
            <span key={name} className={`plivix-loader-cast plivix-loader-cast-${name}`}>
              <span style={slab.cast} />
            </span>
          ))}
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
    </span>
  );
}
