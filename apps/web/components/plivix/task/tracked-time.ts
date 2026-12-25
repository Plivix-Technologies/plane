/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { TIssueLink } from "@plane/types";

const TITLE = /^Tracked time: (\d+h \d{1,2}m)$/;

/**
 * Plivix Monitor keeps the time spent on a task as a link on it: the title is "Tracked time: 3h 20m" and the
 * address ends in /t/<id of the task>. The address tells it from a link that a person added.
 */
export const getTrackedTime = (links: (TIssueLink | undefined)[], taskId: string) => {
  for (const link of links) {
    const time = link?.title?.match(TITLE)?.[1];
    if (!link || !time || !URL.canParse(link.url)) continue;
    const { protocol, pathname } = new URL(link.url);
    if (protocol === "https:" && pathname.replace(/\/$/, "") === `/t/${taskId}`) return { time, url: link.url };
  }
  return undefined;
};
