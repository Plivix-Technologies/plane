/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { Button } from "@makeplane/propel/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@makeplane/propel/components/popover";
import { RepeatOutline } from "@makeplane/propel/icons";
import { cn } from "@plane/utils";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { plivixService } from "@/services/plivix.service";
import type { TRepeat, TTaskRef } from "@/services/plivix.service";
import { useTaskExtras } from "../use-extras";

const UNITS: { value: TRepeat["unit"]; one: string; many: string }[] = [
  { value: "day", one: "day", many: "days" },
  { value: "weekday", one: "weekday (Mon to Fri)", many: "weekdays (Mon to Fri)" },
  { value: "week", one: "week", many: "weeks" },
  { value: "month", one: "month", many: "months" },
  { value: "year", one: "year", many: "years" },
];
const SHORT: Record<TRepeat["unit"], [one: string, many: string]> = {
  day: ["Daily", "days"],
  weekday: ["Weekdays", "weekdays"],
  week: ["Weekly", "weeks"],
  month: ["Monthly", "months"],
  year: ["Yearly", "years"],
};
const DEFAULT: TRepeat = { unit: "week", every: 1, new_task: false };

const describe = ({ unit, every }: TRepeat) => (every === 1 ? SHORT[unit][0] : `Every ${every} ${SHORT[unit][1]}`);

/** The server opens a repeating task again a moment after it is done */
export const REPEAT_DELAY = 2500;

const FIELD_CLASSNAME =
  "h-8 rounded-md border border-strong bg-surface-1 px-2 text-body-xs-regular text-primary outline-none focus:border-accent-strong";

type Props = { task: TTaskRef; isDone: boolean; disabled: boolean };

/** Next to the dates of a task: if and how often it comes back. */
export function RepeatButton({ task, isDone, disabled }: Props) {
  const { workspaceSlug, projectId, issueId } = task;
  const { extras, change, refresh } = useTaskExtras(task);
  const { fetchIssue } = useIssueDetail();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(DEFAULT);
  const repeat = extras?.repeat;
  const comesBack = isDone && !!repeat;

  useEffect(() => {
    if (!comesBack) return;
    const timer = setTimeout(() => {
      void fetchIssue(workspaceSlug, projectId, issueId);
      void refresh();
    }, REPEAT_DELAY);
    return () => clearTimeout(timer);
  }, [comesBack, fetchIssue, refresh, workspaceSlug, projectId, issueId]);

  if (!extras || (disabled && !repeat)) return null;

  const save = (next: TRepeat | null) => {
    setIsOpen(false);
    void change(
      () => (next ? plivixService.setRepeat(task, next) : plivixService.removeRepeat(task)),
      (current) => ({ ...current, repeat: next })
    );
  };

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        if (open) setDraft(repeat ?? DEFAULT);
        setIsOpen(open);
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        render={
          <button
            type="button"
            aria-label={repeat ? `Repeats: ${describe(repeat)}` : "Repeat this task"}
            title={repeat ? undefined : "Repeat this task"}
            className={cn(
              "flex h-6 shrink-0 items-center gap-1 rounded-md px-1 text-caption-md-medium enabled:hover:bg-layer-transparent-hover",
              repeat ? "text-accent-primary" : "text-tertiary"
            )}
          >
            <RepeatOutline className="size-3.5" />
            {repeat && describe(repeat)}
          </button>
        }
      />
      <PopoverContent align="start">
        <form
          className="flex w-64 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            save(draft);
          }}
        >
          <div className="text-body-xs-semibold text-primary">Repeat</div>
          <div className="flex items-center gap-2 text-body-xs-regular text-secondary">
            Every
            <input
              aria-label="How many"
              type="number"
              min={1}
              max={99}
              required
              value={draft.every || ""}
              onChange={(event) => setDraft({ ...draft, every: Number(event.target.value) })}
              className={cn(FIELD_CLASSNAME, "w-14")}
            />
            <select
              aria-label="Unit"
              value={draft.unit}
              onChange={(event) => setDraft({ ...draft, unit: event.target.value as TRepeat["unit"] })}
              className={cn(FIELD_CLASSNAME, "min-w-0 flex-1")}
            >
              {UNITS.map(({ value, one, many }) => (
                <option key={value} value={value}>
                  {draft.every === 1 ? one : many}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="flex flex-col gap-1.5 text-body-xs-regular text-secondary">
            <legend className="mb-1.5 text-caption-md-medium text-tertiary">When the task is done</legend>
            {[
              { value: false, label: "Open it again with the next dates" },
              { value: true, label: "Keep it done and make a new task" },
            ].map(({ value, label }) => (
              <label key={label} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="when-done"
                  className="accent-[var(--brand-default)]"
                  checked={draft.new_task === value}
                  onChange={() => setDraft({ ...draft, new_task: value })}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="flex justify-end gap-2">
            {repeat && (
              <Button
                variant="secondary"
                size="sm"
                stretch="auto"
                type="button"
                label="Stop repeating"
                onClick={() => save(null)}
              />
            )}
            <Button variant="primary" size="sm" stretch="auto" type="submit" label="Save" />
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
