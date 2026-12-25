/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { observer } from "mobx-react";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import { chatService } from "@/services/chat.service";
import type { TMessage } from "@/services/chat.service";
import { Composer } from "./composer";
import { MessageItem } from "./message-item";
import { MessageList } from "./message-list";
import { useMessages } from "./use-chat";

type Props = {
  workspaceSlug: string;
  channelId: string;
  parentId: string;
  userId?: string;
  canWrite: boolean;
  canDeleteAll: boolean;
  onClose: () => void;
  /** The number of replies in the channel changed, or its first message */
  onChanged: () => void;
  onCreateTask?: (message: TMessage) => void;
};

/** A message and its replies, next to the channel. On a phone it covers the channel. */
export const ThreadPanel = observer(function ThreadPanel(props: Props) {
  const { workspaceSlug, channelId, parentId, userId, canWrite, canDeleteAll, onClose, onChanged, onCreateTask } =
    props;
  const chat = useMessages(workspaceSlug, channelId, parentId);
  const { parent } = chat;

  return (
    <aside
      aria-label="Thread"
      className="absolute inset-0 z-[2] flex flex-col bg-surface-1 md:static md:w-[26rem] md:shrink-0 md:border-l md:border-subtle"
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-subtle pr-2 pl-4">
        <h2 className="text-body-sm-semibold text-primary">Thread</h2>
        <IconButton
          variant="ghost"
          size="sm"
          icon={<Icon icon={CloseOutline} />}
          aria-label="Close thread"
          onClick={onClose}
        />
      </div>
      <MessageList
        workspaceSlug={workspaceSlug}
        chat={chat}
        intro={
          parent && (
            <div className="border-b border-subtle pb-3">
              <MessageItem
                workspaceSlug={workspaceSlug}
                message={parent}
                canWrite={canWrite}
                canDeleteAll={canDeleteAll}
                onChange={(message) => {
                  void chat.replace(message);
                  onChanged();
                }}
                onDeleted={() => {
                  onChanged();
                  onClose();
                }}
                onCreateTask={onCreateTask}
              />
            </div>
          )
        }
        userId={userId}
        canWrite={canWrite}
        canDeleteAll={canDeleteAll}
        onCreateTask={onCreateTask}
      />
      {canWrite && parent && !parent.is_deleted && (
        <div className="shrink-0 px-4 pb-4">
          <Composer
            key={parentId}
            id={`reply-${parentId}`}
            workspaceSlug={workspaceSlug}
            placeholder="Reply"
            hasFocus
            onSubmit={async (html) => {
              await chatService.createMessage(workspaceSlug, channelId, html, parentId);
              await chat.refresh();
              onChanged();
            }}
          />
        </div>
      )}
    </aside>
  );
});
