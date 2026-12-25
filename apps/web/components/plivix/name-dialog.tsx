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
  DialogDescription,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { setToast } from "@plane/blocks/toast";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  placeholder?: string;
  initialName?: string;
  submitLabel: string;
  /** Rejecting keeps the dialog open and shows the message. */
  onSubmit: (name: string) => Promise<void>;
};

const messageOf = (error: unknown): string => {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") return messageOf(Object.values(error)[0]);
  return "Something went wrong. Please try again.";
};

export function NameDialog(props: Props) {
  const { isOpen, onClose, title, description, placeholder, initialName = "", submitLabel, onSubmit } = props;
  const [name, setName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setName(initialName);
  }, [isOpen, initialName]);

  const save = async () => {
    const value = name.trim();
    if (!value || isSaving) return;
    setIsSaving(true);
    try {
      await onSubmit(value);
      onClose();
    } catch (error) {
      setToast({ type: "error", title: "Not saved", message: messageOf(error) });
    } finally {
      setIsSaving(false);
    }
  };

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
                <DialogTitle>{title}</DialogTitle>
                {description && <DialogDescription>{description}</DialogDescription>}
              </DialogHeading>
            </DialogHeader>
            <DialogBody>
              <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
                Name
                <input
                  // oxlint-disable-next-line jsx_a11y/no-autofocus -- the dialog has only this field
                  autoFocus
                  value={name}
                  maxLength={255}
                  placeholder={placeholder}
                  onChange={(event) => setName(event.target.value)}
                  className="h-9 w-full rounded-md border border-strong bg-surface-1 px-3 text-body-sm-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong"
                />
              </label>
            </DialogBody>
          </DialogMain>
          <DialogActions>
            <Button variant="secondary" size="md" stretch="auto" type="button" label="Cancel" onClick={onClose} />
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              type="submit"
              label={submitLabel}
              loading={isSaving}
              disabled={!name.trim()}
            />
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
