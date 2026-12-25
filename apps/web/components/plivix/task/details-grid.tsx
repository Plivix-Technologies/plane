/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ComponentType, ReactNode } from "react";
import { observer } from "mobx-react";
import {
  AssigneeOutline,
  CalendarOutline,
  CyclesOutline,
  EstimateOutline,
  LabelsOutline,
  ListOutline,
  ParentOutline,
  FlagOutline,
  TickCircleOutline,
  TickOutline,
  TimeTrackingOutline,
} from "@makeplane/propel/icons";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { DateSelect } from "@plane/blocks/property-select";
import type { TIssue } from "@plane/types";
import { cn, getDate, getIssueDueDateClassName, renderFormattedPayloadDate } from "@plane/utils";
import { EstimateSelect } from "@/components/dropdowns/estimate/estimate-select";
import { MemberSelect } from "@/components/dropdowns/member/member-select";
import { PrioritySelect } from "@/components/dropdowns/priority/priority-select";
import { StateSelect } from "@/components/dropdowns/state/state-select";
import { IssueCycleSelect } from "@/components/issues/issue-detail/cycle-select";
import { IssueLabel } from "@/components/issues/issue-detail/label";
import { IssueModuleSelect } from "@/components/issues/issue-detail/module-select";
import { IssueParentSelectRoot } from "@/components/issues/parent-select-root";
import type { TIssueOperations } from "@/components/issues/issue-detail/root";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUserProfile } from "@/hooks/store/user";
import { RepeatButton } from "./repeat-button";
import { getTrackedTime } from "./tracked-time";
import { useSpaceData } from "./use-space-data";

/** A date reads as text until the mouse is on it. */
const DATE_CLASSNAME = "shrink-0 border-transparent bg-transparent px-1 text-body-xs-medium";

function Row({
  icon: RowIcon,
  label,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-9 items-center gap-2">
      <span className="flex w-28 shrink-0 items-center gap-2 text-body-xs-regular text-tertiary">
        <RowIcon className="size-4 shrink-0" />
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  issueOperations: TIssueOperations;
  disabled: boolean;
};

/** The two columns of fields under the name of a task. */
export const TaskDetailsGrid = observer(function TaskDetailsGrid(props: Props) {
  const { workspaceSlug, projectId, issueId, issueOperations, disabled } = props;
  const {
    issue: { getIssueById },
    link: { getLinksByIssueId, getLinkById },
  } = useIssueDetail();
  const { getProjectById } = useProject();
  const { getStateById, getProjectStates } = useProjectState();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();
  const { data: profile } = useUserProfile();
  useSpaceData(workspaceSlug, projectId);
  const task = getIssueById(issueId);
  if (!task) return null;

  const status = getStateById(task.state_id);
  const doneStatus = getProjectStates(projectId)?.find(({ group }) => group === "completed");
  const space = getProjectById(projectId);
  const tracked = getTrackedTime((getLinksByIssueId(issueId) ?? []).map(getLinkById), issueId);
  const update = (data: Partial<TIssue>) => void issueOperations.update(workspaceSlug, projectId, issueId, data);
  const shared = { workspaceSlug, projectId, issueId, issueOperations, disabled };
  const toPayload = (date: Date | null) => (date ? (renderFormattedPayloadDate(date) ?? null) : null);

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-8 gap-y-0.5 @xl:grid-cols-2">
        <Row icon={TickCircleOutline} label="Status">
          <div
            className="flex min-w-0"
            style={
              { "--status": `color-mix(in oklab, ${status?.color ?? "#60646c"}, black 14%)` } as React.CSSProperties
            }
          >
            <StateSelect
              testId="work-item-state-select"
              value={task.state_id}
              onChange={(state_id) => update({ state_id })}
              projectId={projectId}
              disabled={disabled}
              variant="pill-lg"
              className="border-transparent bg-(--status) text-caption-md-semibold text-white uppercase hover:bg-(--status) hover:opacity-90 disabled:bg-(--status) disabled:text-white [&_svg]:brightness-0 [&_svg]:invert"
              tooltip
            />
          </div>
          {!disabled && doneStatus && status?.group !== "completed" && (
            <IconButton
              variant="ghost"
              size="sm"
              icon={<Icon icon={TickOutline} />}
              aria-label="Mark complete"
              onClick={() => update({ state_id: doneStatus.id })}
            />
          )}
        </Row>
        <Row icon={AssigneeOutline} label="Assignees">
          <MemberSelect
            testId="work-item-assignee-select"
            value={task.assignee_ids ?? []}
            onChange={(assignee_ids) => update({ assignee_ids })}
            disabled={disabled}
            projectId={projectId}
            placeholder="Empty"
            multiple
            variant="select-ghost-md"
            tooltip={{ heading: "Assignees" }}
          />
        </Row>
        <Row icon={CalendarOutline} label="Dates">
          <span className="shrink-0">
            <DateSelect
              testId="work-item-start-date-select"
              placeholder="Start"
              className={DATE_CLASSNAME}
              value={getDate(task.start_date) ?? null}
              onChange={(date) => update({ start_date: toPayload(date) })}
              maxDate={getDate(task.target_date) ?? undefined}
              disabled={disabled}
              clearable
              icon={<CalendarOutline />}
              weekStartsOn={profile?.start_of_the_week}
              variant="pill-md"
              tooltipHeading="Start date"
              showTooltip
            />
          </span>
          <span aria-hidden="true" className="text-placeholder">
            →
          </span>
          <span className="shrink-0">
            <DateSelect
              testId="work-item-due-date-select"
              placeholder="Due"
              value={getDate(task.target_date) ?? null}
              onChange={(date) => update({ target_date: toPayload(date) })}
              minDate={getDate(task.start_date) ?? undefined}
              disabled={disabled}
              clearable
              className={cn(DATE_CLASSNAME, getIssueDueDateClassName(task.target_date, status?.group))}
              icon={<CalendarOutline />}
              weekStartsOn={profile?.start_of_the_week}
              variant="pill-md"
              tooltipHeading="Due date"
              showTooltip
            />
          </span>
          <RepeatButton
            task={{ workspaceSlug, projectId, issueId }}
            isDone={status?.group === "completed"}
            disabled={disabled}
          />
        </Row>
        <Row icon={FlagOutline} label="Priority">
          <PrioritySelect
            testId="work-item-priority-select"
            value={task.priority}
            onChange={(priority) => update({ priority })}
            disabled={disabled}
            variant="select-ghost-md"
            tooltip
          />
        </Row>
        {areEstimateEnabledByProjectId(projectId) && (
          <Row icon={EstimateOutline} label="Estimate">
            <EstimateSelect
              value={task.estimate_point ?? undefined}
              onChange={(estimate_point) => update({ estimate_point })}
              projectId={projectId}
              disabled={disabled}
              variant="select-ghost-md"
              placeholder="Empty"
              tooltip
            />
          </Row>
        )}
        {tracked && (
          <Row icon={TimeTrackingOutline} label="Time tracked">
            <a
              href={tracked.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md px-2 py-1 text-body-xs-medium text-primary hover:bg-layer-transparent-hover"
            >
              {tracked.time}
            </a>
          </Row>
        )}
        <Row icon={LabelsOutline} label="Tags">
          <IssueLabel workspaceSlug={workspaceSlug} projectId={projectId} issueId={issueId} disabled={disabled} />
        </Row>
        {space?.module_view && (
          <Row icon={ListOutline} label="Lists">
            <IssueModuleSelect className="w-full grow" {...shared} />
          </Row>
        )}
        {space?.cycle_view && (
          <Row icon={CyclesOutline} label="Sprint">
            <IssueCycleSelect className="h-8 w-full grow" {...shared} />
          </Row>
        )}
        <Row icon={ParentOutline} label="Parent task">
          <IssueParentSelectRoot className="w-full grow" {...shared} />
        </Row>
      </div>
    </div>
  );
});
