/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { TIssue } from "@plane/types";

/** What an automation or a repeat can change in a task */
export const AUTOMATED_PROPERTIES = [
  "state_id",
  "priority",
  "assignee_ids",
  "label_ids",
  "module_ids",
  "start_date",
  "target_date",
  "completed_at",
] as const satisfies (keyof TIssue)[];

/** The server is done with its own changes this long after someone changed a task */
const DELAY = 2500;

const spaces = new Set<string>();
const latest = new Map<string, symbol>();

/** Remembers if the server changes the tasks of a space by itself, so other spaces need no extra requests. */
export const setChangesByItself = (projectId: string, isOn: boolean) => {
  if (isOn) spaces.add(projectId);
  else spaces.delete(projectId);
};

/** Reads a task again after the automations of its space had time to run. A newer change of the task goes first. */
export const afterAutomations = (
  projectId: string,
  issueId: string,
  read: (isLatest: () => boolean) => Promise<void>
) => {
  if (!spaces.has(projectId)) return;
  const change = Symbol(issueId);
  latest.set(issueId, change);
  const isLatest = () => latest.get(issueId) === change;
  setTimeout(() => {
    if (!isLatest()) return;
    read(isLatest)
      // The next time that the list is loaded shows it too
      .catch(() => undefined)
      .finally(() => {
        if (isLatest()) latest.delete(issueId);
      });
  }, DELAY);
};
