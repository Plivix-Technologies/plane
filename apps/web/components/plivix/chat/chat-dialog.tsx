/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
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
import { Switch } from "@makeplane/propel/components/switch";
import { useUser } from "@/hooks/store/user";
import { chatService } from "@/services/chat.service";
import type { TChannel } from "@/services/chat.service";
import { PeopleField, TEXT_FIELD } from "./people-field";
import { chatFailed } from "./use-chat";

/** What the window is for: a new channel, a new conversation, or a change to a channel */
export type TChatDialog = { type: "channel" } | { type: "direct" } | { type: "edit" | "people"; channel: TChannel };

type Props = {
  workspaceSlug: string;
  dialog: TChatDialog | undefined;
  onClose: () => void;
  onSaved: (channel: TChannel) => void;
};

const TITLES = { channel: "New channel", direct: "New message", edit: "Edit channel", people: "Add people" };
const BUTTONS = { channel: "Create", direct: "Open", edit: "Save", people: "Add" };

export const ChatDialog = observer(function ChatDialog({ workspaceSlug, dialog, onClose, onSaved }: Props) {
  const { data: me } = useUser();
  // Keeps its text while the window fades out
  const [shown, setShown] = useState<TChatDialog>({ type: "channel" });
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [people, setPeople] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!dialog) return;
    const channel = "channel" in dialog ? dialog.channel : undefined;
    setShown(dialog);
    setName(channel?.name ?? "");
    setTopic(channel?.topic ?? "");
    setIsPrivate(channel?.is_private ?? false);
    setPeople([]);
  }, [dialog]);

  const { type } = shown;
  const channel = "channel" in shown ? shown.channel : undefined;
  const hasDetails = type === "channel" || type === "edit";
  const canSave = hasDetails ? !!name.trim() : people.length > 0;

  const request = () => {
    const data = { name: name.trim(), topic: topic.trim(), is_private: isPrivate };
    if (type === "direct") return chatService.openDirect(workspaceSlug, people);
    if (!channel) return chatService.createChannel(workspaceSlug, { ...data, member_ids: people });
    if (type === "people") return chatService.addPeople(workspaceSlug, channel.id, people);
    return chatService.updateChannel(workspaceSlug, channel.id, data);
  };
  const save = async () => {
    if (!canSave || isSaving) return;
    setIsSaving(true);
    try {
      onSaved(await request());
      onClose();
    } catch (error) {
      chatFailed(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={!!dialog} onOpenChange={(open) => !open && onClose()}>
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
                <DialogTitle>{TITLES[type]}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody>
              <div className="flex flex-col gap-4">
                {hasDetails && (
                  <>
                    <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
                      Name
                      <input
                        value={name}
                        maxLength={80}
                        placeholder="e.g. design"
                        onChange={(event) => setName(event.target.value)}
                        className={TEXT_FIELD}
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
                      What is it about? (optional)
                      <input
                        value={topic}
                        maxLength={250}
                        onChange={(event) => setTopic(event.target.value)}
                        className={TEXT_FIELD}
                      />
                    </label>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-body-xs-medium text-secondary">Private</p>
                        <p className="text-caption-md-regular text-tertiary">
                          {isPrivate
                            ? "Only people who are added can see it."
                            : "Everyone in the workspace can find and join it. Guests can't."}
                        </p>
                      </div>
                      <Switch size="md" checked={isPrivate} onCheckedChange={setIsPrivate} aria-label="Private" />
                    </div>
                  </>
                )}
                {type !== "edit" && (
                  <PeopleField
                    label={type === "direct" ? "To" : "People"}
                    value={people}
                    onChange={setPeople}
                    exclude={channel?.member_ids ?? (me ? [me.id] : [])}
                  />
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
              label={BUTTONS[type]}
              loading={isSaving}
              disabled={!canSave}
            />
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
});
