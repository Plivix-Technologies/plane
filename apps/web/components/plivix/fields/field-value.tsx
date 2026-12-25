/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ComponentType } from "react";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import {
  CalendarOutline,
  CheckSquareOutline,
  DropdownOutline,
  EstimateOutline,
  LinkOutline,
  TextOutline,
} from "@makeplane/propel/icons";
import { DateSelect } from "@plane/blocks/property-select";
import { cn, getDate, renderFormattedPayloadDate } from "@plane/utils";
import type { TField, TFieldType, TFieldValue } from "@/services/plivix.service";
import { InlineInput } from "../task/inline-input";

export const FIELD_TYPES: { type: TFieldType; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { type: "dropdown", label: "Dropdown", Icon: DropdownOutline },
  { type: "text", label: "Text", Icon: TextOutline },
  { type: "number", label: "Number", Icon: EstimateOutline },
  { type: "date", label: "Date", Icon: CalendarOutline },
  { type: "checkbox", label: "Checkbox", Icon: CheckSquareOutline },
  { type: "url", label: "Website", Icon: LinkOutline },
];

type Props = {
  field: TField;
  value: TFieldValue | undefined;
  onChange: (value: TFieldValue) => void;
  disabled: boolean;
  /** What an empty field shows */
  placeholder?: string;
};

/** Shows and changes the value of a task in one field, in the task window and in a list. */
export function FieldValue({ field, value, onChange, disabled, placeholder = "Empty" }: Props) {
  if (field.type === "checkbox")
    return (
      <span className="flex px-1.5">
        <Checkbox
          checked={value === true}
          disabled={disabled}
          onCheckedChange={(isChecked) => onChange(isChecked)}
          aria-label={field.name}
        />
      </span>
    );

  if (field.type === "date")
    return (
      <DateSelect
        value={getDate(String(value ?? "")) ?? null}
        onChange={(date) => onChange(date ? (renderFormattedPayloadDate(date) ?? null) : null)}
        placeholder={placeholder}
        disabled={disabled}
        clearable
        variant="pill-md"
        className="border-transparent bg-transparent px-1.5 text-body-xs-medium"
      />
    );

  if (field.type === "dropdown") {
    const chosen = field.options.find(({ id }) => id === value);
    return (
      <Menu>
        <MenuTrigger
          disabled={disabled}
          render={
            <button
              type="button"
              aria-label={`${field.name}: ${chosen?.name ?? placeholder}`}
              className={cn(
                "max-w-full truncate rounded-md px-2 py-0.5 text-body-xs-medium",
                chosen ? "text-white" : "text-placeholder enabled:hover:bg-layer-transparent-hover"
              )}
              style={chosen && { backgroundColor: `color-mix(in oklab, ${chosen.color}, black 10%)` }}
            >
              {chosen?.name ?? placeholder}
            </button>
          }
        />
        <MenuContent side="bottom" align="start">
          {field.options.map(({ id, name, color }) => (
            <MenuItem
              key={id}
              label={name}
              icon={<span className="size-3 rounded-sm" style={{ backgroundColor: color }} />}
              selected={id === value}
              onClick={() => onChange(id === value ? null : id)}
            />
          ))}
        </MenuContent>
      </Menu>
    );
  }

  const text = value === null || value === undefined ? "" : String(value);
  const save = (next: string) => {
    if (!next) onChange(null);
    else if (field.type === "number") onChange(Number(next));
    else if (field.type === "url" && !/^https?:\/\//i.test(next)) onChange(`https://${next}`);
    else onChange(next);
  };
  return (
    <span className="flex w-full min-w-0 items-center gap-1">
      <InlineInput
        label={field.name}
        value={text}
        onSave={save}
        placeholder={placeholder}
        maxLength={2000}
        // A web address may be typed without https://
        type={field.type === "number" ? "number" : "text"}
        disabled={disabled}
        canBeEmpty
        className="h-7 w-full text-body-xs-medium"
      />
      {field.type === "url" && /^https?:\/\//i.test(text) && (
        <a href={text} target="_blank" rel="noopener noreferrer" aria-label={`Open ${text}`} className="shrink-0 p-1">
          <LinkOutline className="size-3.5 text-tertiary hover:text-primary" />
        </a>
      )}
    </span>
  );
}
