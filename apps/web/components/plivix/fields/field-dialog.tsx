/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { Button } from "@makeplane/propel/components/button";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
import { plivixService } from "@/services/plivix.service";
import type { TField, TFieldOption, TFieldType } from "@/services/plivix.service";
import { useRefreshSpaceExtras } from "../use-extras";
import { FIELD_TYPES } from "./field-value";

const COLORS = ["#6647f0", "#0f7fd6", "#0f9d9f", "#2f8f4e", "#e16b16", "#d33d79", "#b42318", "#8d6e63"];
const INPUT_CLASSNAME =
  "h-9 w-full rounded-md border border-strong bg-surface-1 px-3 text-body-sm-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong";

const newOption = (index: number): TFieldOption => ({
  id: crypto.randomUUID(),
  name: "",
  color: COLORS[index % COLORS.length],
});

type Props = {
  workspaceSlug: string;
  projectId: string;
  /** The field to change. Without it, a new one is made. */
  field?: TField;
  isOpen: boolean;
  onClose: () => void;
};

export function FieldDialog({ workspaceSlug, projectId, field, isOpen, onClose }: Props) {
  const refresh = useRefreshSpaceExtras();
  const [type, setType] = useState<TFieldType>("dropdown");
  const [name, setName] = useState("");
  const [options, setOptions] = useState<TFieldOption[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setType(field?.type ?? "dropdown");
    setName(field?.name ?? "");
    setOptions(field?.options.length ? field.options : [newOption(0), newOption(1)]);
  }, [isOpen, field]);

  const filled = options.filter((option) => option.name.trim());
  const canSave = !!name.trim() && (type !== "dropdown" || filled.length > 0);

  const save = async () => {
    if (!canSave || isSaving) return;
    setIsSaving(true);
    const data = { name: name.trim(), type, options: type === "dropdown" ? filled : [] };
    try {
      if (field) await plivixService.updateField(workspaceSlug, projectId, field.id, data);
      else await plivixService.createField(workspaceSlug, projectId, data);
      refresh(projectId);
      onClose();
    } catch {
      setToast({ type: "error", title: "Field not saved", message: "Please try again in a moment." });
    } finally {
      setIsSaving(false);
    }
  };

  const setOption = (id: string, data: Partial<TFieldOption>) =>
    setOptions((current) => current.map((option) => (option.id === id ? { ...option, ...data } : option)));

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void save();
          }}
        >
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>{field ? "Edit field" : "New field"}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody>
              <div className="flex flex-col gap-4">
                {!field && (
                  <fieldset className="grid grid-cols-3 gap-2">
                    <legend className="mb-1.5 text-body-xs-medium text-secondary">Type</legend>
                    {FIELD_TYPES.map(({ type: option, label, Icon: TypeIcon }) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={option === type}
                        onClick={() => setType(option)}
                        className={cn(
                          "flex items-center gap-2 rounded-md border px-2.5 py-2 text-body-xs-medium",
                          option === type
                            ? "border-accent-strong bg-accent-primary/10 text-primary"
                            : "border-subtle text-secondary hover:bg-layer-transparent-hover"
                        )}
                      >
                        <TypeIcon className="size-4 shrink-0" />
                        {label}
                      </button>
                    ))}
                  </fieldset>
                )}
                <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
                  Name
                  <input
                    value={name}
                    maxLength={255}
                    placeholder="e.g. Client, Budget"
                    onChange={(event) => setName(event.target.value)}
                    className={INPUT_CLASSNAME}
                  />
                </label>
                {type === "dropdown" && (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1.5 text-body-xs-medium text-secondary">Options</legend>
                    {options.map((option, index) => (
                      <div key={option.id} className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Color of option ${index + 1}`}
                          value={option.color}
                          onChange={(event) => setOption(option.id, { color: event.target.value })}
                          className="size-6 shrink-0 cursor-pointer rounded-sm border-none bg-transparent p-0"
                        />
                        <input
                          aria-label={`Option ${index + 1}`}
                          value={option.name}
                          maxLength={100}
                          placeholder={`Option ${index + 1}`}
                          onChange={(event) => setOption(option.id, { name: event.target.value })}
                          className={INPUT_CLASSNAME}
                        />
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon={<Icon icon={CloseOutline} />}
                          aria-label={`Remove option ${index + 1}`}
                          onClick={() => setOptions((current) => current.filter(({ id }) => id !== option.id))}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      className="self-start rounded-sm text-body-xs-medium text-accent-primary"
                      onClick={() => setOptions((current) => [...current, newOption(current.length)])}
                    >
                      + Add option
                    </button>
                    {field && (
                      <p className="text-caption-md-regular text-tertiary">
                        Tasks lose their choice when you remove its option.
                      </p>
                    )}
                  </fieldset>
                )}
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
              label={field ? "Save" : "Create"}
              loading={isSaving}
              disabled={!canSave}
            />
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
