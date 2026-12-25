/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import {
  ChatOutline,
  DeleteOutline,
  EditOutline,
  HashOutline,
  LockOutline,
  LogOutOutline,
  MoreHorizontalOutline,
  UserPlusOutline,
} from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageHead } from "@/components/core/page-title";
import { CreateUpdateIssueModal } from "@/components/issues/issue-modal/modal";
import { useProject } from "@/hooks/store/use-project";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import { chatService } from "@/services/chat.service";
import type { TChannel, TMessage } from "@/services/chat.service";
import { SectionHeader } from "../header/section-header";
import { SectionPage } from "../section-page";
import { ChatDialog } from "./chat-dialog";
import type { TChatDialog } from "./chat-dialog";
import { showFailure } from "../form-dialog";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { ThreadPanel } from "./thread-panel";
import { chatUrl, useChannelName, useChannels, useMessages } from "./use-chat";

const textOf = (html: string) =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();

/** A task from a message: its first line is the name, and what does not fit in a name is the description */
const taskOf = ({ html }: TMessage) => {
  const text = textOf(html);
  const isOneLine = text.length <= 255 && !/<(img|image-component|li|pre|br)|<\/p>.*<p/s.test(html);
  return { name: text.slice(0, 255), description_html: isOneLine ? "<p></p>" : html };
};

const ICON = "size-4 shrink-0 text-tertiary";
export const ChannelIcon = ({ channel, className = ICON }: { channel: TChannel; className?: string }) =>
  channel.is_direct ? (
    <ChatOutline className={className} />
  ) : channel.is_private ? (
    <LockOutline className={className} />
  ) : (
    <HashOutline className={className} />
  );

const Conversation = observer(function Conversation({
  workspaceSlug,
  channel,
}: {
  workspaceSlug: string;
  channel: TChannel;
}) {
  const router = useAppRouter();
  const thread = useSearchParams().get("thread") ?? undefined;
  const { data: me } = useUser();
  const { allowPermissions } = useUserPermissions();
  const { joinedProjectIds } = useProject();
  const { mutate, markRead } = useChannels(workspaceSlug);
  const nameOf = useChannelName();
  const chat = useMessages(workspaceSlug, channel.id);
  const [dialog, setDialog] = useState<TChatDialog | undefined>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [taskFrom, setTaskFrom] = useState<TMessage | undefined>();
  // The line "New" stays where it was when the person came in
  const [readUntil] = useState(channel.last_read_at);

  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE);
  const isMember = isAdmin || allowPermissions([EUserPermissions.MEMBER], EUserPermissionsLevel.WORKSPACE);
  const canDeleteAll = isAdmin && !channel.is_direct;
  const isOwner = isAdmin || channel.created_by === me?.id;
  const name = nameOf(channel);
  const title = channel.is_direct ? name : `#${name}`;
  const newest = chat.messages.at(-1)?.created_at;

  // Everything that came in while the person looks at it is read
  useEffect(() => {
    const read = () => {
      if (document.visibilityState !== "visible" || !channel.is_member || !channel.unread || !newest) return;
      const last = channel.last_message_at ?? newest;
      void markRead(channel, new Date(last) > new Date(newest) ? last : newest);
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [channel, newest, markRead]);

  const run = async (request: Promise<unknown>) => {
    try {
      await request;
      await mutate();
    } catch (error) {
      showFailure(error);
    }
  };
  const openThread = (message?: TMessage) => router.replace(chatUrl(workspaceSlug, channel.id, message?.id));
  const createTask = isMember && joinedProjectIds.length > 0 ? setTaskFrom : undefined;

  return (
    <>
      <PageHead title={title} />
      <ChatDialog
        workspaceSlug={workspaceSlug}
        dialog={dialog}
        onClose={() => setDialog(undefined)}
        onSaved={() => void mutate()}
      />
      <ConfirmDialog
        isOpen={isDeleting}
        handleClose={() => setIsDeleting(false)}
        handleSubmit={async () => {
          setIsDeleting(false);
          router.push(`/${workspaceSlug}/`);
          await run(chatService.deleteChannel(workspaceSlug, channel.id));
        }}
        isSubmitting={false}
        primaryButtonText={{ default: "Delete channel" }}
        title="Delete channel"
        content={`#${channel.name} and all its messages will be deleted for everyone. This can't be undone.`}
      />
      <CreateUpdateIssueModal
        isOpen={!!taskFrom}
        onClose={() => setTaskFrom(undefined)}
        data={taskFrom && taskOf(taskFrom)}
      />
      <AppHeader
        header={
          <SectionHeader icon={<ChannelIcon channel={channel} />} title={name}>
            {channel.topic && (
              <span className="hidden max-w-80 truncate text-body-xs-regular text-tertiary lg:block">
                {channel.topic}
              </span>
            )}
            {!channel.is_direct && (
              <span className="px-1 text-body-xs-regular text-tertiary max-md:hidden">
                {channel.member_ids.length} {channel.member_ids.length === 1 ? "person" : "people"}
              </span>
            )}
            {channel.is_member && (
              <Menu>
                <MenuTrigger
                  render={
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<Icon icon={MoreHorizontalOutline} />}
                      aria-label="Channel options"
                    />
                  }
                />
                <MenuContent side="bottom" align="end">
                  <MenuItem
                    label={channel.is_muted ? "Turn notifications on" : "Mute"}
                    onClick={() => void run(chatService.mute(workspaceSlug, channel.id, !channel.is_muted))}
                  />
                  {!channel.is_direct && isMember && (
                    <>
                      <MenuItem
                        icon={<Icon icon={UserPlusOutline} />}
                        label="Add people"
                        onClick={() => setDialog({ type: "people", channel })}
                      />
                      <MenuItem
                        icon={<Icon icon={EditOutline} />}
                        label="Edit channel"
                        onClick={() => setDialog({ type: "edit", channel })}
                      />
                    </>
                  )}
                  {!channel.is_direct && (
                    <>
                      <MenuSeparator />
                      <MenuItem
                        icon={<Icon icon={LogOutOutline} />}
                        label="Leave channel"
                        onClick={() => {
                          if (channel.is_private) router.push(`/${workspaceSlug}/`);
                          void run(chatService.leave(workspaceSlug, channel.id));
                        }}
                      />
                      {isMember && isOwner && (
                        <MenuItem
                          icon={<Icon icon={DeleteOutline} />}
                          label="Delete channel"
                          onClick={() => setIsDeleting(true)}
                        />
                      )}
                    </>
                  )}
                </MenuContent>
              </Menu>
            )}
          </SectionHeader>
        }
      />
      <ContentWrapper>
        <div className="relative flex size-full overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col">
            <MessageList
              workspaceSlug={workspaceSlug}
              chat={chat}
              intro={
                <div className="flex flex-col gap-1 px-4 pt-8 md:px-5">
                  <span className="mb-1 grid size-12 place-items-center rounded-xl bg-accent-subtle text-accent-primary">
                    <ChannelIcon channel={channel} className="size-6" />
                  </span>
                  <h2 className="text-heading-sm-semibold text-primary">{title}</h2>
                  <p className="text-body-xs-regular text-secondary">
                    {channel.topic ||
                      (channel.is_direct
                        ? "Only the people in this conversation can read it."
                        : `This is the start of #${name}.`)}
                  </p>
                </div>
              }
              readUntil={readUntil}
              userId={me?.id}
              canWrite={channel.is_member}
              canDeleteAll={canDeleteAll}
              onReply={openThread}
              onCreateTask={createTask}
            />
            <div className="shrink-0 px-4 pb-4 md:px-5">
              {channel.is_member ? (
                <Composer
                  id={`message-${channel.id}`}
                  workspaceSlug={workspaceSlug}
                  placeholder={`Message ${title}`}
                  onSubmit={async (html) => {
                    await chatService.createMessage(workspaceSlug, channel.id, html);
                    await Promise.all([chat.refresh(), mutate()]);
                  }}
                />
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-subtle bg-layer-1 px-4 py-3">
                  <p className="text-body-xs-regular text-secondary">Join #{name} to write in it.</p>
                  <Button
                    variant="primary"
                    size="md"
                    stretch="auto"
                    label="Join channel"
                    onClick={() => void run(chatService.join(workspaceSlug, channel.id))}
                  />
                </div>
              )}
            </div>
          </div>
          {thread && (
            <ThreadPanel
              key={thread}
              workspaceSlug={workspaceSlug}
              channelId={channel.id}
              parentId={thread}
              userId={me?.id}
              canWrite={channel.is_member}
              canDeleteAll={canDeleteAll}
              onClose={() => openThread()}
              onChanged={() => void chat.refresh()}
              onCreateTask={createTask}
            />
          )}
        </div>
      </ContentWrapper>
    </>
  );
});

export const ChatPage = observer(function ChatPage(props: { workspaceSlug: string; channelId: string }) {
  const { workspaceSlug, channelId } = props;
  const { channels, error } = useChannels(workspaceSlug);
  const channel = channels?.find(({ id }) => id === channelId);
  if (channel) return <Conversation key={channel.id} workspaceSlug={workspaceSlug} channel={channel} />;
  return (
    <SectionPage icon={<ChatOutline className={ICON} />} title="Chat">
      <p className="p-5 text-body-xs-regular text-secondary">
        {channels
          ? "This channel is not there anymore, or you are not in it."
          : error
            ? "The chat could not be loaded. Check your connection."
            : "Loading…"}
      </p>
    </SectionPage>
  );
});
