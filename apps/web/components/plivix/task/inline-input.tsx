/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useRef, useState } from "react";
import { cn } from "@plane/utils";

type Props = {
  value: string;
  onSave: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  maxLength?: number;
  type?: "text" | "number" | "url";
  disabled?: boolean;
  /** Without it, an emptied text goes back to what it was. */
  canBeEmpty?: boolean;
};

/** Text that is changed in its place: Enter or a click elsewhere saves, Escape goes back. */
export function InlineInput(props: Props) {
  const { value, onSave, label, placeholder, className, maxLength, type = "text", disabled, canBeEmpty } = props;
  const [text, setText] = useState(value);
  const isCancelled = useRef(false);

  useEffect(() => setText(value), [value]);

  const save = () => {
    const next = text.trim();
    if (isCancelled.current || (!next && !canBeEmpty)) setText(value);
    else if (next !== value) onSave(next);
    isCancelled.current = false;
  };

  return (
    <input
      aria-label={label}
      type={type}
      step={type === "number" ? "any" : undefined}
      value={text}
      disabled={disabled}
      placeholder={placeholder}
      maxLength={maxLength}
      onChange={(event) => setText(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          // Only this text goes back, the task stays open
          event.stopPropagation();
          isCancelled.current = true;
          event.currentTarget.blur();
        }
      }}
      className={cn(
        "min-w-0 rounded-md border border-transparent bg-transparent px-1.5 text-primary outline-none placeholder:text-placeholder enabled:hover:bg-layer-transparent-hover enabled:focus:border-accent-strong enabled:focus:bg-surface-1",
        className
      )}
    />
  );
}
