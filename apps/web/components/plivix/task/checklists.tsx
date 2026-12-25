/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { AddOutline, CheckSquareOutline, CloseOutline, DeleteOutline } from "@makeplane/propel/icons";
import { EntityDetailWidgetToolbarTextButton } from "@plane/blocks/entity-detail";
import { cn } from "@plane/utils";
import { MemberSelect } from "@/components/dropdowns/member/member-select";
import { plivixService } from "@/services/plivix.service";
import type { TChecklist, TChecklistItem, TTaskRef } from "@/services/plivix.service";
import { useTaskExtras } from "../use-extras";
import { InlineInput } from "./inline-input";

type TExtras = ReturnType<typeof useTaskExtras>;

/** "Checklist" among the buttons under the description */
export function AddChecklistButton({ task, disabled }: { task: TTaskRef; disabled: boolean }) {
  const { change } = useTaskExtras(task);
  const [isBusy, setIsBusy] = useState(false);
  const add = async () => {
    setIsBusy(true);
    await change(() => plivixService.createChecklist(task, "Checklist"));
    setIsBusy(false);
  };
  return (
    <EntityDetailWidgetToolbarTextButton
      icon={<CheckSquareOutline className="size-3.5 shrink-0" />}
      label="Checklist"
      disabled={disabled || isBusy}
      onClick={() => void add()}
    />
  );
}

function NewItem({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex items-center gap-2 pl-1"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!name.trim()) return;
        onAdd(name.trim());
        setName("");
      }}
    >
      <AddOutline className="size-4 shrink-0 text-tertiary" />
      <input
        aria-label="New item"
        value={name}
        maxLength={500}
        placeholder="Add item"
        onChange={(event) => setName(event.target.value)}
        className="h-8 min-w-0 flex-1 bg-transparent text-body-xs-regular text-primary outline-none placeholder:text-tertiary"
      />
    </form>
  );
}

const ChecklistCard = observer(function ChecklistCard(props: {
  task: TTaskRef;
  checklist: TChecklist;
  change: TExtras["change"];
  disabled: boolean;
}) {
  const { task, checklist, change, disabled } = props;
  const { items } = checklist;
  const done = items.filter(({ is_done }) => is_done).length;

  const withChecklist = (update: (checklist: TChecklist) => TChecklist | null) =>
    ((extras) => ({
      ...extras,
      checklists: extras.checklists.flatMap((other) => (other.id === checklist.id ? (update(other) ?? []) : other)),
    })) satisfies Parameters<TExtras["change"]>[1];

  const updateItem = (item: TChecklistItem, data: Partial<TChecklistItem>) =>
    void change(
      () => plivixService.updateChecklistItem(task, checklist.id, item.id, data),
      withChecklist((current) => ({
        ...current,
        items: current.items.map((other) => (other.id === item.id ? { ...other, ...data } : other)),
      }))
    );

  return (
    <section aria-label={checklist.name} className="rounded-lg border border-subtle">
      <div className="group/title flex items-center gap-2 px-2 py-1.5">
        <InlineInput
          label="Name of the checklist"
          value={checklist.name}
          maxLength={255}
          disabled={disabled}
          onSave={(name) =>
            void change(
              () => plivixService.updateChecklist(task, checklist.id, { name }),
              withChecklist((current) => ({ ...current, name }))
            )
          }
          className="h-7 flex-1 text-body-xs-semibold"
        />
        <span className="shrink-0 text-caption-md-medium text-tertiary">
          {done}/{items.length}
        </span>
        <span className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-layer-2" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-success-primary transition-[width]"
            style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }}
          />
        </span>
        {!disabled && (
          <IconButton
            variant="ghost"
            size="xs"
            icon={<Icon icon={DeleteOutline} />}
            aria-label={`Delete ${checklist.name}`}
            onClick={() =>
              void change(
                () => plivixService.deleteChecklist(task, checklist.id),
                withChecklist(() => null)
              )
            }
          />
        )}
      </div>
      <ul className="border-t border-subtle px-2 py-1">
        {items.map((item) => (
          <li
            key={item.id}
            className="group/item flex min-h-8 items-center gap-2 rounded-md pl-1 hover:bg-layer-transparent-hover"
          >
            <Checkbox
              checked={item.is_done}
              disabled={disabled}
              onCheckedChange={(is_done) => updateItem(item, { is_done })}
              aria-label={item.name}
            />
            <InlineInput
              label={`Name of ${item.name}`}
              value={item.name}
              maxLength={500}
              disabled={disabled}
              onSave={(name) => updateItem(item, { name })}
              className={cn("h-7 flex-1 text-body-xs-regular", item.is_done && "text-tertiary line-through")}
            />
            {(!disabled || item.assignee_id) && (
              <span
                className={cn(
                  "shrink-0",
                  !item.assignee_id &&
                    "opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100 pointer-coarse:opacity-100"
                )}
              >
                <MemberSelect
                  value={item.assignee_id}
                  onChange={(id) => updateItem(item, { assignee_id: id === item.assignee_id ? null : id })}
                  projectId={task.projectId}
                  disabled={disabled}
                  multiple={false}
                  variant="icon-md"
                  tooltip
                />
              </span>
            )}
            {!disabled && (
              <span className="shrink-0 opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
                <IconButton
                  variant="ghost"
                  size="xs"
                  icon={<Icon icon={CloseOutline} />}
                  aria-label={`Delete ${item.name}`}
                  onClick={() =>
                    void change(
                      () => plivixService.deleteChecklistItem(task, checklist.id, item.id),
                      withChecklist((current) => ({
                        ...current,
                        items: current.items.filter(({ id }) => id !== item.id),
                      }))
                    )
                  }
                />
              </span>
            )}
          </li>
        ))}
        {!disabled && (
          <li>
            <NewItem
              onAdd={(name) =>
                void change(
                  () => plivixService.createChecklistItem(task, checklist.id, name),
                  withChecklist((current) => ({
                    ...current,
                    items: [
                      ...current.items,
                      {
                        id: `new-${name}-${items.length}`,
                        name,
                        is_done: false,
                        assignee_id: null,
                        sort_order: Infinity,
                      },
                    ],
                  }))
                )
              }
            />
          </li>
        )}
      </ul>
    </section>
  );
});

export function TaskChecklists({ task, disabled }: { task: TTaskRef; disabled: boolean }) {
  const { extras, change } = useTaskExtras(task);
  if (!extras?.checklists.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-body-sm-semibold text-primary">Checklists</h3>
      {extras.checklists.map((checklist) => (
        <ChecklistCard key={checklist.id} task={task} checklist={checklist} change={change} disabled={disabled} />
      ))}
    </div>
  );
}
