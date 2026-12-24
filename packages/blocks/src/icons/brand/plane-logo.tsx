/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import * as React from "react";

export type PlaneLogoProps = React.ComponentPropsWithoutRef<"svg">;

/** The Plivix mark. It keeps Plane's component name so that newer Plane releases merge easily. */
export function PlaneLogo({ width = "29", height = "52", className, color = "currentColor" }: PlaneLogoProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="688 404 674 1241"
      fill={color}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <polygon points="936,424 1342,658 1342,948 936,718" />
      <polygon points="708,692 1060,901 1060,1624 708,1416" />
      <polygon points="1342,948 1342,1309 1102,1171 1102,1059" />
    </svg>
  );
}
