/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Avatar } from "@makeplane/propel/components/avatar";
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
import { setToast } from "@plane/blocks/toast";
import { cn, getFileURL } from "@plane/utils";
import { useMember } from "@/hooks/store/use-member";
import { plivixService } from "@/services/plivix.service";
import type { TTeam } from "@/services/plivix.service";

export const COLORS = ["#2c2163", "#6647f0", "#0f9d9f", "#0f7fd6", "#2f8f4e", "#e16b16", "#d33d79", "#8d6e63"];

type Props = {
  workspaceSlug: string;
  team?: TTeam;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export const TeamDialog = observer(function TeamDialog({ workspaceSlug, team, isOpen, onClose, onSaved }: Props) {
  const {
    getUserDetails,
    workspace: { workspaceMemberIds },
  } = useMember();
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(team?.name ?? "");
    setColor(team?.color ?? COLORS[0]);
    setMemberIds(team?.member_ids ?? []);
  }, [isOpen, team]);

  const save = async () => {
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    const data = { name: name.trim(), color, member_ids: memberIds };
    try {
      if (team) await plivixService.updateTeam(workspaceSlug, team.id, data);
      else await plivixService.createTeam(workspaceSlug, data);
      onSaved();
      onClose();
    } catch (error) {
      const message = (error as { name?: string[] })?.name?.[0] ?? "Check your connection and try again.";
      setToast({ type: "error", title: "Team not saved", message });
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
            void save();
          }}
        >
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>{team ? "Edit team" : "Create team"}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody>
              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-body-xs-medium text-secondary">
                  Name
                  <input
                    value={name}
                    maxLength={255}
                    placeholder="e.g. Design, Development"
                    onChange={(event) => setName(event.target.value)}
                    className="h-9 w-full rounded-md border border-strong bg-surface-1 px-3 text-body-sm-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong"
                  />
                </label>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-body-xs-medium text-secondary">Color</legend>
                  <div className="flex gap-2">
                    {COLORS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-label={`Color ${option}`}
                        aria-pressed={option === color}
                        onClick={() => setColor(option)}
                        className={cn("size-6 rounded-full outline-offset-2", option === color && "outline-2")}
                        style={{ backgroundColor: option, outlineColor: option }}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-1.5 text-body-xs-medium text-secondary">People</legend>
                  <div className="vertical-scrollbar scrollbar-sm max-h-56 overflow-y-auto rounded-md border border-subtle p-1">
                    {(workspaceMemberIds ?? []).map((id) => {
                      const user = getUserDetails(id);
                      if (!user) return null;
                      return (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-body-xs-regular text-primary hover:bg-layer-transparent-hover"
                        >
                          <input
                            type="checkbox"
                            className="accent-[var(--brand-default)]"
                            checked={memberIds.includes(id)}
                            onChange={() =>
                              setMemberIds((ids) =>
                                ids.includes(id) ? ids.filter((memberId) => memberId !== id) : [...ids, id]
                              )
                            }
                          />
                          <Avatar
                            size="sm"
                            alt=""
                            fallback={user.display_name[0]?.toUpperCase()}
                            src={getFileURL(user.avatar_url)}
                          />
                          <span className="truncate">{user.display_name}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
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
              label={team ? "Save" : "Create"}
              loading={isSaving}
              disabled={!name.trim()}
            />
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
});
