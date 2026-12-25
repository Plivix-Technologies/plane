/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { Switch } from "@makeplane/propel/components/switch";
import { whiteboardService } from "@/services/whiteboard.service";
import type { TWhiteboard } from "@/services/whiteboard.service";
import { FormDialog } from "../form-dialog";
import { TEXT_FIELD } from "../people-field";

type Props = {
  workspaceSlug: string;
  /** Empty for a new board */
  board?: TWhiteboard;
  /** Only who made it chooses who sees it */
  canSetPrivate: boolean;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (board: TWhiteboard) => void;
};

export function WhiteboardDialog(props: Props) {
  const { workspaceSlug, board, canSetPrivate, isOpen, onClose, onSaved } = props;
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(board?.name ?? "");
    setIsPrivate(board?.is_private ?? false);
    // oxlint-disable-next-line react/exhaustive-deps -- a list that is loaded again must not undo what is typed
  }, [isOpen]);

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={board ? "Edit whiteboard" : "New whiteboard"}
      submitLabel={board ? "Save" : "Create"}
      canSubmit={!!name.trim()}
      onSubmit={async () => {
        const data = { name: name.trim(), ...(canSetPrivate && { is_private: isPrivate }) };
        onSaved(
          board
            ? await whiteboardService.update(workspaceSlug, board.id, data)
            : await whiteboardService.create(workspaceSlug, data)
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
        Name
        <input
          value={name}
          maxLength={255}
          placeholder="e.g. Ideas for the new website"
          onChange={(event) => setName(event.target.value)}
          className={TEXT_FIELD}
        />
      </label>
      {canSetPrivate && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-body-xs-medium text-secondary">Private</p>
            <p className="text-caption-md-regular text-tertiary">
              {isPrivate ? "Only you can see it." : "All members of the workspace can see it and draw on it."}
            </p>
          </div>
          <Switch size="md" checked={isPrivate} onCheckedChange={setIsPrivate} aria-label="Private" />
        </div>
      )}
    </FormDialog>
  );
}
