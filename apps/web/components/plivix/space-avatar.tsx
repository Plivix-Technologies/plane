/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { TLogoProps } from "@plane/types";
import { Logo } from "@plane/blocks/emoji-icon-picker";
import { cn } from "@plane/utils";

const COLORS = ["#6647f0", "#0f9d9f", "#e16b16", "#0f7fd6", "#d33d79", "#2f8f4e", "#8d6e63", "#5f55ee"];

export const colorFor = (text: string) => {
  let sum = 0;
  for (const char of text) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return COLORS[sum % COLORS.length];
};

type Props = { id?: string; name?: string; logo?: TLogoProps; size?: number; className?: string };

/** The space's own emoji or icon, or its first letter on a color. */
export function SpaceAvatar({ id = "", name = "", logo, size = 20, className }: Props) {
  const hasLogo = !!logo?.in_use && !!(logo.in_use === "emoji" ? logo.emoji?.value : logo.icon?.name);
  if (hasLogo)
    return (
      <span className={cn("grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
        <Logo logo={logo} size={Math.round(size * 0.8)} />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-[5px] font-semibold text-white uppercase", className)}
      style={{ width: size, height: size, fontSize: size * 0.55, backgroundColor: colorFor(id) }}
    >
      {[...name.trim()][0] ?? "?"}
    </span>
  );
}
