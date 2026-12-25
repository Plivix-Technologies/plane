/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { differenceInCalendarDays, format, isValid } from "date-fns";
import { getDate } from "./datetime";

const DAY_WORDS_LIMIT = 1;

/**
 * @returns {string | undefined} the day as people say it: "Today", "Tomorrow", "Dec 28", "Jan 3, 2027"
 * @description The year shows only when it is not the current one, and near days are words in the language of the page
 * @param {string | Date} date
 */
export const renderFriendlyDate = (date: string | Date | undefined | null): string | undefined => {
  const parsedDate = getDate(date);
  if (!parsedDate || !isValid(parsedDate)) return;
  const today = new Date();
  const daysAway = differenceInCalendarDays(parsedDate, today);
  if (Math.abs(daysAway) <= DAY_WORDS_LIMIT) {
    const language = typeof document === "undefined" ? "en" : document.documentElement.lang || "en";
    const words = new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(daysAway, "day");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return format(parsedDate, parsedDate.getFullYear() === today.getFullYear() ? "MMM d" : "MMM d, yyyy");
};
