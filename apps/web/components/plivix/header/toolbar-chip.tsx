/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "@plane/utils";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  icon?: ReactNode;
  label: string;
  isOn?: boolean;
};

/** The small rounded buttons above a view: Group, Subtasks, Columns. */
export function ToolbarChip({ ref, icon, label, isOn, className, ...rest }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-subtle-1 bg-surface-1 px-2.5 text-caption-md-medium whitespace-nowrap text-secondary outline-none hover:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-accent-strong",
        isOn && "border-accent-subtle bg-accent-subtle text-accent-primary hover:bg-accent-subtle-hover",
        className
      )}
    >
      {icon}
      {label}
    </button>
  );
}
