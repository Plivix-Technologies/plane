/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Switch } from "@makeplane/propel/components/switch";
import { DateSelect } from "@plane/blocks/property-select";
import { cn, getDate, renderFormattedPayloadDate } from "@plane/utils";
import { useUser } from "@/hooks/store/user";
import { goalService } from "@/services/goal.service";
import type { TGoal } from "@/services/goal.service";
import { FormDialog } from "../form-dialog";
import { PeopleField, TEXT_FIELD } from "../people-field";
import { COLORS } from "../teams/team-dialog";

type Props = {
  workspaceSlug: string;
  /** Empty for a new goal */
  goal?: TGoal;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (goal: TGoal) => void;
};

export const GoalDialog = observer(function GoalDialog({ workspaceSlug, goal, isOpen, onClose, onSaved }: Props) {
  const { data: me } = useUser();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [owners, setOwners] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setName(goal?.name ?? "");
    setDescription(goal?.description ?? "");
    setColor(goal?.color ?? COLORS[0]);
    setDueDate(goal?.due_date ?? null);
    setIsPrivate(goal?.is_private ?? false);
    setOwners(goal?.owner_ids ?? (me ? [me.id] : []));
    // oxlint-disable-next-line react/exhaustive-deps -- a goal that is loaded again must not undo what is typed
  }, [isOpen]);

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={goal ? "Edit goal" : "New goal"}
      submitLabel={goal ? "Save" : "Create"}
      canSubmit={!!name.trim()}
      onSubmit={async () => {
        const data = {
          name: name.trim(),
          description: description.trim(),
          color,
          due_date: dueDate,
          is_private: isPrivate,
          owner_ids: owners,
        };
        onSaved(
          goal
            ? await goalService.updateGoal(workspaceSlug, goal.id, data)
            : await goalService.createGoal(workspaceSlug, data)
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
        Name
        <input
          value={name}
          maxLength={255}
          placeholder="e.g. 10 new clients this quarter"
          onChange={(event) => setName(event.target.value)}
          className={TEXT_FIELD}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
        Description (optional)
        <textarea
          value={description}
          maxLength={5000}
          rows={3}
          onChange={(event) => setDescription(event.target.value)}
          className={cn(TEXT_FIELD, "h-auto py-2")}
        />
      </label>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="flex flex-col items-start gap-1.5">
          <p className="text-body-xs-medium text-secondary">Due date</p>
          <DateSelect
            value={getDate(dueDate) ?? null}
            onChange={(date) => setDueDate(date ? (renderFormattedPayloadDate(date) ?? null) : null)}
            placeholder="No date"
            clearable
            variant="pill-md"
          />
        </div>
        <fieldset>
          <legend className="mb-2.5 text-body-xs-medium text-secondary">Color</legend>
          <div className="flex gap-2">
            {COLORS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={`Color ${option}`}
                aria-pressed={option === color}
                onClick={() => setColor(option)}
                className={cn("size-5 rounded-full outline-offset-2", option === color && "outline-2")}
                style={{ backgroundColor: option, outlineColor: option }}
              />
            ))}
          </div>
        </fieldset>
      </div>
      <PeopleField label="Owners" value={owners} onChange={setOwners} exclude={[]} />
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-body-xs-medium text-secondary">Private</p>
          <p className="text-caption-md-regular text-tertiary">
            {isPrivate ? "Only its owners and who made it can see it." : "All members of the workspace can see it."}
          </p>
        </div>
        <Switch size="md" checked={isPrivate} onCheckedChange={setIsPrivate} aria-label="Private" />
      </div>
    </FormDialog>
  );
});
