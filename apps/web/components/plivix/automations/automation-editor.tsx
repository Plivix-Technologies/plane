/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import {
  DialogActions,
  DialogBody,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { ArrowNarrowRightOutline, CloseOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { plivixService } from "@/services/plivix.service";
import type {
  TAutomation,
  TAutomationAction,
  TAutomationActionType,
  TAutomationCondition,
  TAutomationData,
  TAutomationTrigger,
} from "@/services/plivix.service";
import { Choice, Choices } from "./choice";
import { ACTIONS, CONDITIONS, describe, keysOf, TRIGGERS } from "./options";
import type { TOptions } from "./options";

const FIELD_CLASSNAME =
  "w-full rounded-md border border-strong bg-surface-1 px-3 text-body-sm-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong";

export type TDraft = Omit<TAutomationData, "is_active"> & Partial<Pick<TAutomation, "id">>;

export const NEW_AUTOMATION: TDraft = {
  name: "",
  trigger: "status",
  trigger_from: [],
  trigger_to: [],
  conditions: [],
  actions: [{ type: "status", value: "" }],
};

/** Rows without an id of their own get one, so that removing a row does not mix up the others. */
type TRow<T> = T & { key: string };
const withKey = <T,>(row: T): TRow<T> => ({ ...row, key: crypto.randomUUID() });

const isComplete = ({ type, value }: TAutomationAction) => {
  if (type === "comment") return !!String(value).trim();
  return typeof value === "number" || value === null || value.length > 0;
};

const optionsOf = <T extends string>(record: Record<T, { label: string }>) =>
  keysOf(record).map((id) => ({ id, name: record[id].label }));

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-subtle p-4">
      <h3 className="text-body-sm-semibold text-primary">{title}</h3>
      {children}
    </section>
  );
}

function RemovableRow({ label, onRemove, children }: { label: string; onRemove?: () => void; children: ReactNode }) {
  return (
    <div className="flex items-start gap-1 rounded-md bg-layer-1 p-2">
      <div className="flex min-w-0 flex-1 flex-col gap-2">{children}</div>
      {onRemove && (
        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          icon={<Icon icon={CloseOutline} />}
          aria-label={label}
          onClick={onRemove}
        />
      )}
    </div>
  );
}

const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="self-start rounded-sm text-body-xs-medium text-accent-primary">
    + {label}
  </button>
);

function ActionValue({
  action: { type, value },
  options,
  onChange,
}: {
  action: TAutomationAction;
  options: TOptions;
  onChange: (value: TAutomationAction["value"]) => void;
}) {
  const { label, kind, isMany } = ACTIONS[type];
  if (type === "comment")
    return (
      <textarea
        aria-label="Comment"
        value={String(value)}
        maxLength={2000}
        rows={3}
        placeholder="Write a comment"
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD_CLASSNAME} py-2`}
      />
    );
  if (!kind)
    return (
      <div className="flex items-center gap-2 text-body-xs-regular text-secondary">
        <Choice
          label={label}
          options={[
            { id: "days", name: "Days after it runs" },
            { id: "empty", name: "No date" },
          ]}
          value={value === null ? "empty" : "days"}
          onChange={(id) => onChange(id === "empty" ? null : 0)}
        />
        {typeof value === "number" && (
          <input
            type="number"
            aria-label="Days"
            min={0}
            max={3650}
            value={value}
            onChange={(event) => onChange(Math.min(3650, Math.max(0, Math.trunc(Number(event.target.value)))))}
            className={`${FIELD_CLASSNAME} h-8 max-w-20`}
          />
        )}
      </div>
    );
  return isMany ? (
    <Choices label={label} options={options[kind]} value={Array.isArray(value) ? value : []} onChange={onChange} />
  ) : (
    <Choice label={label} options={options[kind]} value={String(value)} onChange={onChange} />
  );
}

type Props = {
  workspaceSlug: string;
  projectId: string;
  draft: TDraft;
  options: TOptions;
  onClose: () => void;
  onSaved: () => void;
};

/** "When" on the left and "Then" on the right */
export const AutomationEditor = observer(function AutomationEditor(props: Props) {
  const { workspaceSlug, projectId, draft, options, onClose, onSaved } = props;
  const [name, setName] = useState(draft.name);
  const [trigger, setTrigger] = useState(draft.trigger);
  // What has been deleted since is left out, because the server does not take it
  const existing = (kind: keyof TOptions | undefined, ids: string[]) =>
    kind ? ids.filter((id) => options[kind].some((option) => option.id === id)) : [];
  const [from, setFrom] = useState(() => existing(TRIGGERS[draft.trigger].kind, draft.trigger_from));
  const [to, setTo] = useState(() => existing(TRIGGERS[draft.trigger].kind, draft.trigger_to));
  const [conditions, setConditions] = useState(() =>
    draft.conditions.map((row) => withKey({ ...row, values: existing(CONDITIONS[row.type].kind, row.values) }))
  );
  const [actions, setActions] = useState(() =>
    draft.actions.map((row) => {
      const { kind, isMany } = ACTIONS[row.type];
      if (!kind) return withKey(row);
      const ids = existing(kind, Array.isArray(row.value) ? row.value : [String(row.value)]);
      return withKey<TAutomationAction>({ ...row, value: isMany ? ids : (ids[0] ?? "") });
    })
  );
  const [isSaving, setIsSaving] = useState(false);

  const { kind, hasFrom } = TRIGGERS[trigger];
  const data = {
    trigger,
    trigger_from: hasFrom ? from : [],
    trigger_to: kind ? to : [],
    conditions: conditions.map(({ key: _, ...row }): TAutomationCondition => row),
    actions: actions.map(({ key: _, ...row }): TAutomationAction => row),
  };
  const canSave =
    data.actions.length > 0 &&
    data.actions.every(isComplete) &&
    data.conditions.every(({ values }) => values.length > 0);

  const setAction = (key: string, action: TAutomationAction) =>
    setActions((rows) => rows.map((row) => (row.key === key ? { ...action, key } : row)));
  const setCondition = (key: string, change: Partial<TAutomationCondition>) =>
    setConditions((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const save = async () => {
    if (!canSave || isSaving) return;
    setIsSaving(true);
    const saved = { ...data, name: name.trim() || describe(data, options).slice(0, 255) };
    try {
      if (draft.id) await plivixService.updateAutomation(workspaceSlug, projectId, draft.id, saved);
      else await plivixService.createAutomation(workspaceSlug, projectId, { ...saved, is_active: true });
      onSaved();
    } catch {
      setToast({ type: "error", title: "Automation not saved", message: "Please try again in a moment." });
      setIsSaving(false);
    }
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void save();
      }}
    >
      <DialogMain>
        <DialogHeader>
          <DialogHeading>
            <DialogTitle>{draft.id ? "Edit automation" : "New automation"}</DialogTitle>
          </DialogHeading>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-4">
            <input
              aria-label="Name of the automation"
              value={name}
              maxLength={255}
              placeholder="Name (optional)"
              onChange={(event) => setName(event.target.value)}
              className={`${FIELD_CLASSNAME} h-9`}
            />
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <Column title="When">
                <Choice
                  label="When"
                  options={optionsOf(TRIGGERS)}
                  value={trigger}
                  onChange={(id) => {
                    setTrigger(id as TAutomationTrigger);
                    setFrom([]);
                    setTo([]);
                  }}
                />
                {kind && (
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-body-xs-regular text-secondary">
                    {hasFrom && (
                      <>
                        From
                        <Choices
                          label="From"
                          placeholder="Any"
                          options={options[kind]}
                          value={from}
                          onChange={setFrom}
                        />
                      </>
                    )}
                    {hasFrom ? "To" : "Which"}
                    <Choices
                      label={hasFrom ? "To" : "Which"}
                      placeholder="Any"
                      options={options[kind]}
                      value={to}
                      onChange={setTo}
                    />
                  </div>
                )}
                {conditions.length > 0 && <h4 className="text-body-xs-medium text-secondary">And only if</h4>}
                {conditions.map(({ key, type, values, is_not }) => (
                  <RemovableRow
                    key={key}
                    label="Remove condition"
                    onRemove={() => setConditions((rows) => rows.filter((row) => row.key !== key))}
                  >
                    <div className="flex gap-2">
                      <Choice
                        label="Condition"
                        options={optionsOf(CONDITIONS)}
                        value={type}
                        onChange={(id) => setCondition(key, { type: id as TAutomationCondition["type"], values: [] })}
                      />
                      <Choice
                        label="Is or is not"
                        options={[
                          { id: "is", name: "Is" },
                          { id: "not", name: "Is not" },
                        ]}
                        value={is_not ? "not" : "is"}
                        onChange={(id) => setCondition(key, { is_not: id === "not" })}
                      />
                    </div>
                    <Choices
                      label={CONDITIONS[type].label}
                      options={options[CONDITIONS[type].kind]}
                      value={values}
                      onChange={(ids) => setCondition(key, { values: ids })}
                    />
                  </RemovableRow>
                ))}
                <AddButton
                  label="Add condition"
                  onClick={() =>
                    setConditions((rows) => [...rows, withKey({ type: "priority", values: [], is_not: false })])
                  }
                />
              </Column>
              <ArrowNarrowRightOutline
                aria-hidden="true"
                className="size-5 shrink-0 rotate-90 self-center text-tertiary md:rotate-0"
              />
              <Column title="Then">
                {actions.map((action) => (
                  <RemovableRow
                    key={action.key}
                    label="Remove action"
                    onRemove={
                      actions.length > 1
                        ? () => setActions((rows) => rows.filter(({ key }) => key !== action.key))
                        : undefined
                    }
                  >
                    <Choice
                      label="Action"
                      options={optionsOf(ACTIONS)}
                      value={action.type}
                      onChange={(id) => {
                        const type = id as TAutomationActionType;
                        setAction(action.key, { type, value: ACTIONS[type].empty });
                      }}
                    />
                    <ActionValue
                      action={action}
                      options={options}
                      onChange={(value) => setAction(action.key, { type: action.type, value })}
                    />
                  </RemovableRow>
                ))}
                <AddButton
                  label="Add action"
                  onClick={() => setActions((rows) => [...rows, withKey({ type: "priority", value: "" })])}
                />
              </Column>
            </div>
          </div>
        </DialogBody>
      </DialogMain>
      <DialogActions>
        <Button variant="secondary" size="md" stretch="auto" type="button" label="Cancel" onClick={onClose} />
        <Button
          variant="primary"
          size="md"
          stretch="auto"
          type="submit"
          label={draft.id ? "Save" : "Create"}
          loading={isSaving}
          disabled={!canSave}
        />
      </DialogActions>
    </form>
  );
});
