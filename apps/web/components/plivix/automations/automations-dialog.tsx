/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseGroup,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import { AutomationsPanel } from "./automations-panel";

type Props = { workspaceSlug: string; projectId: string; isOpen: boolean; onClose: () => void };

/** The automations of a space, on top of its tasks */
export function AutomationsDialog({ workspaceSlug, projectId, isOpen, onClose }: Props) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogCloseGroup>
          <IconButton
            size="sm"
            variant="ghost"
            icon={<Icon icon={CloseOutline} />}
            aria-label="Close"
            render={<DialogClose />}
          />
        </DialogCloseGroup>
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>Automations</DialogTitle>
              <DialogDescription>When something happens in this space, the rest is done for you.</DialogDescription>
            </DialogHeading>
          </DialogHeader>
          <DialogBody>
            <AutomationsPanel workspaceSlug={workspaceSlug} projectId={projectId} />
          </DialogBody>
        </DialogMain>
      </DialogContent>
    </Dialog>
  );
}
