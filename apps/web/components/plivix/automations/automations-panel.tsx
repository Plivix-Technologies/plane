/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Button } from "@makeplane/propel/components/button";
import { Dialog, DialogContent } from "@makeplane/propel/components/dialog";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Switch } from "@makeplane/propel/components/switch";
import { AddOutline, DeleteOutline, TriggerOutline } from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { Loader } from "@plane/blocks/skeleton";
import { setToast } from "@plane/blocks/toast";
import { cn, renderFormattedDate } from "@plane/utils";
import { useProjectState } from "@/hooks/store/use-project-state";
import { plivixService } from "@/services/plivix.service";
import type { TAutomation, TAutomationData } from "@/services/plivix.service";
import { useSpaceData } from "../task/use-space-data";
import { useRefreshSpaceExtras } from "../use-extras";
import { AutomationEditor, NEW_AUTOMATION } from "./automation-editor";
import type { TDraft } from "./automation-editor";
import { describe, useAutomationOptions } from "./options";

const failed = () =>
  setToast({ type: "error", title: "That didn't work", message: "Check your connection and try again." });

type Props = { workspaceSlug: string; projectId: string };

/** The automations of a space: a switch for each, and a window to make and change them. */
export const AutomationsPanel = observer(function AutomationsPanel({ workspaceSlug, projectId }: Props) {
  useSpaceData(workspaceSlug, projectId);
  const options = useAutomationOptions(workspaceSlug, projectId);
  const { getProjectStates } = useProjectState();
  const refreshSpace = useRefreshSpaceExtras();
  const { data, error, mutate } = useSWR(`PLIVIX_AUTOMATIONS_${projectId}`, () =>
    plivixService.automations(workspaceSlug, projectId)
  );
  const [draft, setDraft] = useState<TDraft | undefined>();
  const [isOpen, setIsOpen] = useState(false);
  const [toDelete, setToDelete] = useState<TAutomation | undefined>();

  const refresh = async () => {
    await mutate();
    refreshSpace(projectId);
  };
  const edit = (next: TDraft) => {
    setDraft(next);
    setIsOpen(true);
  };
  const setActive = async (automation: TAutomation, is_active: boolean) => {
    void mutate(
      data?.map((row) => (row.id === automation.id ? { ...row, is_active } : row)),
      { revalidate: false }
    );
    try {
      await plivixService.updateAutomation(workspaceSlug, projectId, automation.id, { is_active });
    } catch {
      failed();
    }
    await refresh();
  };

  const idsOf = (group: string) =>
    (getProjectStates(projectId) ?? []).filter((state) => state.group === group).map(({ id }) => id);
  const examples: Pick<TAutomationData, "trigger" | "trigger_to" | "actions">[] = [
    { trigger: "status", trigger_to: idsOf("started"), actions: [{ type: "start_date", value: 0 }] },
    { trigger: "due_date_arrives", trigger_to: [], actions: [{ type: "priority", value: "urgent" }] },
    { trigger: "priority", trigger_to: ["urgent"], actions: [{ type: "due_date", value: 1 }] },
  ];

  return (
    <section aria-label="Automations" className="flex flex-col gap-4">
      <ConfirmDialog
        isOpen={!!toDelete}
        handleClose={() => setToDelete(undefined)}
        handleSubmit={async () => {
          try {
            if (toDelete) await plivixService.deleteAutomation(workspaceSlug, projectId, toDelete.id);
          } catch {
            failed();
          }
          setToDelete(undefined);
          await refresh();
        }}
        isSubmitting={false}
        primaryButtonText={{ default: "Delete automation" }}
        title="Delete automation"
        content={`"${toDelete?.name}" will be deleted. What it already did to tasks stays.`}
      />
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent size="lg">
          {draft && (
            <AutomationEditor
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              draft={draft}
              options={options}
              onClose={() => setIsOpen(false)}
              onSaved={() => {
                setIsOpen(false);
                void refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      {error && !data && (
        <p role="alert" className="text-body-xs-regular text-secondary">
          The automations could not be loaded.{" "}
          <button type="button" className="text-accent-primary underline" onClick={() => void mutate()}>
            Try again
          </button>
        </p>
      )}
      {!data && !error && (
        <Loader>
          <Loader.Item height="56px" />
        </Loader>
      )}
      {data && data.length > 0 && (
        <ul className="divide-y divide-subtle rounded-lg border border-subtle">
          {data.map((automation) => {
            const summary = describe(automation, options);
            return (
              <li key={automation.id} className="flex items-center gap-3 px-4 py-3">
                <Switch
                  size="md"
                  checked={automation.is_active}
                  onCheckedChange={(isActive) => void setActive(automation, isActive)}
                  aria-label={`${automation.name} is on`}
                />
                <button
                  type="button"
                  onClick={() => edit(automation)}
                  className={cn("min-w-0 flex-1 rounded-sm text-left", !automation.is_active && "opacity-60")}
                >
                  <span className="block truncate text-body-sm-medium text-primary">{automation.name}</span>
                  {automation.name !== summary && (
                    <span className="block truncate text-body-xs-regular text-secondary">{summary}</span>
                  )}
                  <span className="block text-caption-md-regular text-tertiary">
                    {automation.last_run_at
                      ? `Ran ${automation.run_count} ${automation.run_count === 1 ? "time" : "times"}, last on ${renderFormattedDate(automation.last_run_at)}`
                      : "Has not run yet"}
                  </span>
                </button>
                <IconButton
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={DeleteOutline} />}
                  aria-label={`Delete ${automation.name}`}
                  onClick={() => setToDelete(automation)}
                />
              </li>
            );
          })}
        </ul>
      )}
      {data?.length === 0 && (
        <div className="flex flex-col gap-3">
          <p className="text-body-xs-regular text-secondary">Start with an example, or make your own.</p>
          <div className="grid gap-3 md:grid-cols-3">
            {examples.map((example) => {
              const next = { ...NEW_AUTOMATION, ...example };
              return (
                <button
                  key={example.trigger}
                  type="button"
                  onClick={() => edit(next)}
                  className="flex flex-col gap-2 rounded-lg border border-subtle p-4 text-left text-body-xs-medium text-primary hover:border-strong hover:bg-layer-transparent-hover"
                >
                  <TriggerOutline className="size-5 text-accent-primary" />
                  {describe(next, options)}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {data && (
        <div className="self-start">
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            icon={<Icon icon={AddOutline} />}
            label="Add automation"
            onClick={() => edit(NEW_AUTOMATION)}
          />
        </div>
      )}
    </section>
  );
});
