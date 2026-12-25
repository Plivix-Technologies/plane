/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useId } from "react";
import { Select } from "@plane/blocks/select";
import type { TOption } from "./options";

const shared = {
  getOptionValue: (option: TOption) => option.id,
  getOptionLabel: (option: TOption) => option.name,
  getOptionIcon: (option: TOption) => option.icon,
  pinSelected: false,
  contentSizing: "anchor" as const,
};

type Props = { label: string; options: TOption[]; placeholder?: string };

/** Picks one thing from a list. */
export function Choice(props: Props & { value: string; onChange: (id: string) => void }) {
  const { label, options, placeholder = "Choose", value, onChange } = props;
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Select<TOption>
        {...shared}
        getValues={() => options}
        value={options.find((option) => option.id === value) ?? null}
        onChange={onChange}
        showSearch={options.length > 8}
        placeholder={placeholder}
      >
        <Select.Trigger variant="select-lg" id={id} className="w-full">
          <Select.Value />
        </Select.Trigger>
      </Select>
    </div>
  );
}

/** Picks any number of things from a list. */
export function Choices(props: Props & { value: string[]; onChange: (ids: string[]) => void }) {
  const { label, options, placeholder = "Choose", value, onChange } = props;
  const chosen = options.filter((option) => value.includes(option.id));
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Select<TOption>
        {...shared}
        multiple
        getValues={() => options}
        value={chosen}
        onChange={onChange}
        showSearch={options.length > 8}
        placeholder={placeholder}
      >
        <Select.Trigger variant="select-lg" id={id} className="w-full">
          {chosen.length > 0 ? (
            <span className="flex min-w-0 grow items-center gap-1.5">
              {chosen[0].icon}
              <span className="truncate">{chosen.map(({ name }) => name).join(", ")}</span>
            </span>
          ) : (
            <span className="grow truncate text-left text-placeholder">{placeholder}</span>
          )}
        </Select.Trigger>
      </Select>
    </div>
  );
}
