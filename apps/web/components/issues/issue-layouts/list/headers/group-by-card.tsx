/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { AddOutline, ChevronRightOutline, CircleDashedOutline } from "@makeplane/propel/icons";
// types
import { setToast } from "@plane/blocks/toast";
import type { TIssue, ISearchIssueResponse, TIssueGroupByOptions } from "@plane/types";
import { useTranslation } from "@plane/i18n";
// ui
import { Icon } from "@makeplane/propel/components/icon";
import { Button } from "@makeplane/propel/components/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
// components
import { cn } from "@plane/utils";
import { StatusPill } from "@/components/plivix/status-pill";
import { useStatusGroup } from "@/components/plivix/use-status-group";
import { ExistingIssuesListModal } from "@/components/core/modals/existing-issues-list-modal";
import { MultipleSelectGroupAction } from "@/components/core/multiple-select";
import { CreateUpdateIssueModal } from "@/components/issues/issue-modal/modal";
import { CreateUpdateEpicModal } from "@/components/epic-modal";
// constants
import { useIssueStoreType } from "@/hooks/use-issue-layout-store";
import type { TSelectionHelper } from "@/hooks/use-multiple-select";

interface IHeaderGroupByCard {
  groupID: string;
  groupBy: TIssueGroupByOptions;
  icon?: React.ReactNode;
  title: string;
  count: number;
  issuePayload: Partial<TIssue>;
  canEditProperties: (projectId: string | undefined) => boolean;
  disableIssueCreation?: boolean;
  addIssuesToView?: (issueIds: string[]) => Promise<TIssue>;
  selectionHelpers: TSelectionHelper;
  handleCollapsedGroups: (value: string) => void;
  isExpanded: boolean;
  isEpic?: boolean;
}

export const HeaderGroupByCard = observer(function HeaderGroupByCard(props: IHeaderGroupByCard) {
  const {
    groupID,
    groupBy,
    icon,
    title,
    count,
    issuePayload,
    canEditProperties,
    disableIssueCreation,
    addIssuesToView,
    selectionHelpers,
    handleCollapsedGroups,
    isExpanded,
    isEpic = false,
  } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isOpen, setIsOpen] = useState(false);
  const [openExistingIssueListModal, setOpenExistingIssueListModal] = useState(false);
  // router
  const { workspaceSlug, projectId, moduleId, cycleId } = useParams();
  const storeType = useIssueStoreType();
  // derived values
  const status = useStatusGroup(groupBy, groupID);
  const renderExistingIssueModal = moduleId || cycleId;
  const existingIssuesListModalPayload = moduleId ? { module: moduleId.toString() } : { cycle: true };
  const isGroupSelectionEmpty = selectionHelpers.isGroupSelected(groupID) === "empty";
  // auth
  const canSelectIssues = canEditProperties(projectId?.toString()) && !selectionHelpers.isSelectionDisabled;

  const handleAddIssuesToView = async (data: ISearchIssueResponse[]) => {
    if (!workspaceSlug || !projectId) return;

    const issues = data.map((i) => i.id);

    try {
      await addIssuesToView?.(issues);

      setToast({
        type: "success",
        title: "Success!",
        message: "Work items added to the cycle successfully.",
      });
    } catch (_error) {
      setToast({
        type: "error",
        title: "Error!",
        message: "Selected work items could not be added to the cycle. Please try again.",
      });
    }
  };

  // Without groups, the titles of the columns are enough
  if (!groupBy && !renderExistingIssueModal) return null;

  return (
    <>
      <div className="group/list-header relative flex w-full flex-shrink-0 items-center gap-2 py-1">
        {canSelectIssues && (
          <div className="absolute left-0.5 flex w-4 flex-shrink-0 items-center">
            <MultipleSelectGroupAction
              className={cn(
                "pointer-events-none size-3.5 opacity-0 !outline-none group-focus-within/list-header:pointer-events-auto group-focus-within/list-header:opacity-100 group-hover/list-header:pointer-events-auto group-hover/list-header:opacity-100",
                {
                  "pointer-events-auto opacity-100": !isGroupSelectionEmpty,
                }
              )}
              groupID={groupID}
              selectionHelpers={selectionHelpers}
              disabled={count === 0}
            />
          </div>
        )}

        <button
          type="button"
          aria-label={title}
          aria-expanded={isExpanded}
          className="relative flex min-w-0 cursor-pointer flex-row items-center gap-1.5 rounded-xs text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          onClick={() => handleCollapsedGroups(groupID)}
        >
          <ChevronRightOutline
            className={cn("size-4 shrink-0 text-tertiary transition-transform", isExpanded && "rotate-90")}
          />
          {status ? (
            <StatusPill name={title} color={status.color} group={status.group} />
          ) : (
            <>
              <span className="grid shrink-0 place-items-center overflow-hidden">
                {icon ?? <CircleDashedOutline className="size-3.5" />}
              </span>
              <span className="truncate text-body-xs-semibold text-primary">{title}</span>
            </>
          )}
          <span className="pl-1 text-caption-md-medium text-tertiary">{count || 0}</span>
        </button>

        {!disableIssueCreation &&
          (renderExistingIssueModal ? (
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    stretch="auto"
                    icon={<Icon icon={AddOutline} />}
                    label={t("issue.new")}
                  />
                }
              />
              <MenuContent side="bottom" align="start">
                <MenuItem
                  label="Create work item"
                  onClick={() => {
                    setIsOpen(true);
                  }}
                />
                <MenuItem
                  label="Add an existing work item"
                  onClick={() => {
                    setOpenExistingIssueListModal(true);
                  }}
                />
              </MenuContent>
            </Menu>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              stretch="auto"
              icon={<Icon icon={AddOutline} />}
              label={t("issue.new")}
              onClick={() => {
                setIsOpen(true);
              }}
            />
          ))}

        {isEpic ? (
          <CreateUpdateEpicModal isOpen={isOpen} onClose={() => setIsOpen(false)} data={issuePayload} />
        ) : (
          <CreateUpdateIssueModal
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            data={issuePayload}
            storeType={storeType}
          />
        )}

        {renderExistingIssueModal && (
          <ExistingIssuesListModal
            workspaceSlug={workspaceSlug?.toString()}
            projectId={projectId?.toString()}
            isOpen={openExistingIssueListModal}
            handleClose={() => setOpenExistingIssueListModal(false)}
            searchParams={existingIssuesListModalPayload}
            handleOnSubmit={handleAddIssuesToView}
          />
        )}
      </div>
    </>
  );
});
