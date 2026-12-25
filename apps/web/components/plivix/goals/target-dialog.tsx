/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { cn } from "@plane/utils";
import { useProject } from "@/hooks/store/use-project";
import { goalService } from "@/services/goal.service";
import type { TGoal, TTarget, TTargetType } from "@/services/goal.service";
import { FormDialog } from "../form-dialog";
import { TEXT_FIELD } from "../people-field";
import { useHierarchy } from "../use-hierarchy";

const TYPES: { type: TTargetType; label: string; about: string }[] = [
  { type: "number", label: "Number", about: "Such as 0 to 500 visits" },
  { type: "done", label: "Done or not", about: "One thing that has to happen" },
  { type: "money", label: "Money", about: "Such as Rs 0 to 100,000" },
  { type: "tasks", label: "Tasks", about: "Counts the done tasks of lists" },
];

type Props = {
  workspaceSlug: string;
  goal: TGoal;
  /** Empty for a new target */
  target?: TTarget;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (goal: TGoal) => void;
};

export const TargetDialog = observer(function TargetDialog(props: Props) {
  const { workspaceSlug, goal, target, isOpen, onClose, onSaved } = props;
  const { lists } = useHierarchy(workspaceSlug);
  const { getPartialProjectById } = useProject();
  const [type, setType] = useState<TTargetType>("number");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [start, setStart] = useState("0");
  const [end, setEnd] = useState("");
  const [listIds, setListIds] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setType(target?.type ?? "number");
    setName(target?.name ?? "");
    setUnit(target?.unit ?? "");
    setStart(String(target?.start ?? 0));
    setEnd(target ? String(target.end) : "");
    setListIds(target?.list_ids ?? []);
    // oxlint-disable-next-line react/exhaustive-deps -- a goal that is loaded again must not undo what is typed
  }, [isOpen]);

  const hasNumbers = type === "number" || type === "money";
  const isComplete = hasNumbers
    ? start.trim() !== "" && end.trim() !== "" && Number(start) !== Number(end)
    : type === "done" || listIds.length > 0;

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={target ? "Edit target" : "New target"}
      submitLabel={target ? "Save" : "Add"}
      canSubmit={!!name.trim() && isComplete}
      onSubmit={async () => {
        const data = {
          name: name.trim(),
          ...(!target && { type }),
          ...(hasNumbers && {
            unit: unit.trim(),
            start: Number(start),
            end: Number(end),
            ...(!target && { current: Number(start) }),
          }),
          ...(type === "tasks" && { list_ids: listIds }),
        };
        onSaved(
          target
            ? await goalService.updateTarget(workspaceSlug, goal.id, target.id, data)
            : await goalService.createTarget(workspaceSlug, goal.id, data)
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
        Name
        <input
          value={name}
          maxLength={255}
          placeholder="e.g. Clients who signed"
          onChange={(event) => setName(event.target.value)}
          className={TEXT_FIELD}
        />
      </label>
      {!target && (
        <fieldset>
          <legend className="mb-1.5 text-body-xs-medium text-secondary">Measured in</legend>
          <div className="grid grid-cols-2 gap-2">
            {TYPES.map((option) => (
              <button
                key={option.type}
                type="button"
                aria-pressed={option.type === type}
                onClick={() => setType(option.type)}
                className={cn(
                  "rounded-md border px-3 py-2 text-left",
                  option.type === type ? "border-accent-strong bg-accent-subtle" : "border-subtle hover:border-strong"
                )}
              >
                <span className="block text-body-xs-medium text-primary">{option.label}</span>
                <span className="block text-caption-md-regular text-tertiary">{option.about}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {hasNumbers && (
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              ["Start", start, setStart, "number"],
              ["Target", end, setEnd, "number"],
              [type === "money" ? "Currency" : "Unit", unit, setUnit, "text"],
            ] as const
          ).map(([label, value, setValue, inputType]) => (
            <label key={label} className="flex min-w-0 flex-col gap-1.5 text-body-xs-medium text-secondary">
              {label}
              <input
                type={inputType}
                step="any"
                value={value}
                maxLength={20}
                placeholder={inputType === "text" ? (type === "money" ? "Rs" : "visits") : undefined}
                onChange={(event) => setValue(event.target.value)}
                className={TEXT_FIELD}
              />
            </label>
          ))}
        </div>
      )}
      {type === "tasks" && (
        <fieldset>
          <legend className="mb-1.5 text-body-xs-medium text-secondary">Lists</legend>
          <div className="vertical-scrollbar scrollbar-sm max-h-56 overflow-y-auto rounded-md border border-subtle p-1">
            {lists.map((list) => (
              <div
                key={list.id}
                className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-body-xs-regular text-primary hover:bg-layer-transparent-hover"
              >
                <Checkbox
                  id={`target-list-${list.id}`}
                  checked={listIds.includes(list.id)}
                  onCheckedChange={(isChecked) =>
                    setListIds((ids) => (isChecked ? [...ids, list.id] : ids.filter((id) => id !== list.id)))
                  }
                />
                <label htmlFor={`target-list-${list.id}`} className="flex min-w-0 flex-1 cursor-pointer gap-1.5">
                  <span className="truncate">{list.name}</span>
                  <span className="truncate text-tertiary">in {getPartialProjectById(list.project_id)?.name}</span>
                </label>
              </div>
            ))}
            {!lists.length && (
              <p className="px-2 py-1.5 text-body-xs-regular text-tertiary">Make a list in a space first.</p>
            )}
          </div>
        </fieldset>
      )}
    </FormDialog>
  );
});
