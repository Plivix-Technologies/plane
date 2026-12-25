/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { DeleteOutline, EditOutline, MoreHorizontalOutline } from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { whiteboardService } from "@/services/whiteboard.service";
import type { TWhiteboard } from "@/services/whiteboard.service";
import { showFailure } from "../form-dialog";
import { useWhiteboards } from "./use-whiteboards";
import { WhiteboardDialog } from "./whiteboard-dialog";

type Props = { workspaceSlug: string; board: TWhiteboard; onDeleted?: () => void };

/** Rename, share or delete a whiteboard */
export const WhiteboardMenu = observer(function WhiteboardMenu({ workspaceSlug, board, onDeleted }: Props) {
  const { refresh, isMine, canDelete } = useWhiteboards(workspaceSlug);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <IconButton
              variant="ghost"
              size="sm"
              icon={<Icon icon={MoreHorizontalOutline} />}
              aria-label={`Options for ${board.name}`}
            />
          }
        />
        <MenuContent side="bottom" align="end">
          <MenuItem icon={<Icon icon={EditOutline} />} label="Edit" onClick={() => setIsEditing(true)} />
          {canDelete(board) && (
            <MenuItem icon={<Icon icon={DeleteOutline} />} label="Delete" onClick={() => setIsDeleting(true)} />
          )}
        </MenuContent>
      </Menu>
      <WhiteboardDialog
        workspaceSlug={workspaceSlug}
        board={board}
        canSetPrivate={isMine(board)}
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        onSaved={() => void refresh()}
      />
      <ConfirmDialog
        isOpen={isDeleting}
        handleClose={() => setIsDeleting(false)}
        handleSubmit={async () => {
          setIsDeleting(false);
          try {
            await whiteboardService.remove(workspaceSlug, board.id);
            onDeleted?.();
            void refresh();
          } catch (error) {
            showFailure(error);
          }
        }}
        isSubmitting={false}
        primaryButtonText={{ default: "Delete whiteboard" }}
        title="Delete whiteboard"
        content={`"${board.name}" and everything on it will be deleted for everyone. Tasks stay.`}
      />
    </>
  );
});
