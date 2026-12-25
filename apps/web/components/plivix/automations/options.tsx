/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ReactNode } from "react";
import { Avatar } from "@makeplane/propel/components/avatar";
import { ListOutline } from "@makeplane/propel/icons";
import { PriorityIcon, StateGroupIcon } from "@plane/blocks/icons";
import { ISSUE_PRIORITIES } from "@plane/constants";
import { getFileURL } from "@plane/utils";
import { useLabel } from "@/hooks/store/use-label";
import { useMember } from "@/hooks/store/use-member";
import { useProjectState } from "@/hooks/store/use-project-state";
import type {
  TAutomationAction,
  TAutomationActionType,
  TAutomationCondition,
  TAutomationData,
  TAutomationTrigger,
} from "@/services/plivix.service";
import { useHierarchy } from "../use-hierarchy";

export type TOption = { id: string; name: string; icon?: ReactNode };
export type TOptionKind = "status" | "priority" | "person" | "tag" | "list";
export type TOptions = Record<TOptionKind, TOption[]>;

type TTriggerInfo = { label: string; kind?: TOptionKind; hasFrom?: boolean };
export const TRIGGERS: Record<TAutomationTrigger, TTriggerInfo> = {
  created: { label: "Task is created" },
  status: { label: "Status changes", kind: "status", hasFrom: true },
  priority: { label: "Priority changes", kind: "priority", hasFrom: true },
  assignee_added: { label: "Assignee is added", kind: "person" },
  assignee_removed: { label: "Assignee is removed", kind: "person" },
  tag_added: { label: "Tag is added", kind: "tag" },
  tag_removed: { label: "Tag is removed", kind: "tag" },
  list_added: { label: "Task is added to a list", kind: "list" },
  start_date: { label: "Start date changes" },
  due_date: { label: "Due date changes" },
  due_date_arrives: { label: "Due date arrives" },
  comment: { label: "Comment is added" },
};

export const CONDITIONS: Record<TAutomationCondition["type"], { label: string; kind: TOptionKind }> = {
  status: { label: "Status", kind: "status" },
  priority: { label: "Priority", kind: "priority" },
  assignee: { label: "Assignee", kind: "person" },
  tag: { label: "Tag", kind: "tag" },
  list: { label: "List", kind: "list" },
};

type TActionInfo = { label: string; kind?: TOptionKind; isMany?: boolean; empty: TAutomationAction["value"] };
export const ACTIONS: Record<TAutomationActionType, TActionInfo> = {
  status: { label: "Change status", kind: "status", empty: "" },
  priority: { label: "Change priority", kind: "priority", empty: "" },
  add_assignees: { label: "Add assignees", kind: "person", isMany: true, empty: [] },
  remove_assignees: { label: "Remove assignees", kind: "person", isMany: true, empty: [] },
  add_tags: { label: "Add tags", kind: "tag", isMany: true, empty: [] },
  remove_tags: { label: "Remove tags", kind: "tag", isMany: true, empty: [] },
  add_to_list: { label: "Add to a list", kind: "list", empty: "" },
  start_date: { label: "Set start date", empty: 0 },
  due_date: { label: "Set due date", empty: 0 },
  comment: { label: "Add a comment", empty: "" },
};

export const keysOf = <T extends object>(record: T) => Object.keys(record) as (keyof T)[];

/** What an automation of a space can name. Use it in a component wrapped in `observer`. */
export const useAutomationOptions = (workspaceSlug: string, projectId: string): TOptions => {
  const { getProjectStates } = useProjectState();
  const { getProjectLabels } = useLabel();
  const {
    getUserDetails,
    project: { getProjectMemberIds },
  } = useMember();
  const { lists } = useHierarchy(workspaceSlug);
  return {
    status: (getProjectStates(projectId) ?? []).map(({ id, name, group, color }) => ({
      id,
      name,
      icon: <StateGroupIcon stateGroup={group} color={color} className="size-3.5" />,
    })),
    priority: ISSUE_PRIORITIES.map(({ key, title }) => ({
      id: key,
      // Plane says "Medium" where people know "Normal"
      name: key === "medium" ? "Normal" : title,
      icon: <PriorityIcon priority={key} className="size-3.5" />,
    })),
    person: (getProjectMemberIds(projectId, false) ?? []).flatMap((id) => {
      const person = getUserDetails(id);
      if (!person) return [];
      const icon = (
        <Avatar
          size="2xs"
          alt={person.display_name}
          fallback={person.display_name[0]?.toUpperCase()}
          src={getFileURL(person.avatar_url)}
        />
      );
      return [{ id, name: person.display_name, icon }];
    }),
    tag: (getProjectLabels(projectId) ?? []).map(({ id, name, color }) => ({
      id,
      name,
      icon: <span className="size-3 rounded-full" style={{ backgroundColor: color }} />,
    })),
    list: lists
      .filter(({ project_id }) => project_id === projectId)
      .map(({ id, name }) => ({ id, name, icon: <ListOutline className="size-3.5" /> })),
  };
};

const namesOf = (options: TOption[], ids: string[]) =>
  ids.map((id) => options.find((option) => option.id === id)?.name ?? "something deleted").join(" or ");

const dayOf = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `${days} days later`);

const describeAction = ({ type, value }: TAutomationAction, options: TOptions) => {
  const { label, kind } = ACTIONS[type];
  if (type === "comment") return "add a comment";
  if (typeof value === "number") return `${label.toLowerCase()} to ${dayOf(value)}`;
  if (value === null || !kind) return `empty the ${type === "due_date" ? "due" : "start"} date`;
  const names = namesOf(options[kind], Array.isArray(value) ? value : [value]).replaceAll(" or ", ", ");
  return type === "status" || type === "priority"
    ? `${label.toLowerCase()} to ${names}`
    : `${label.toLowerCase()} ${names}`;
};

/** One sentence, such as "When status changes to Done, then change priority to Low" */
export const describe = (automation: Omit<TAutomationData, "name" | "is_active">, options: TOptions) => {
  const { label, kind, hasFrom } = TRIGGERS[automation.trigger];
  let when = label.toLowerCase();
  if (kind && automation.trigger_from.length > 0) when += ` from ${namesOf(options[kind], automation.trigger_from)}`;
  if (kind && automation.trigger_to.length > 0)
    when += `${hasFrom ? " to" : ":"} ${namesOf(options[kind], automation.trigger_to)}`;
  const only = automation.conditions
    .map(({ type, values, is_not }) => {
      const condition = CONDITIONS[type];
      return `${condition.label.toLowerCase()} is ${is_not ? "not " : ""}${namesOf(options[condition.kind], values)}`;
    })
    .join(" and ");
  const then = automation.actions.map((action) => describeAction(action, options)).join(", ");
  return `When ${when}${only && ` and ${only}`}, then ${then}`;
};
