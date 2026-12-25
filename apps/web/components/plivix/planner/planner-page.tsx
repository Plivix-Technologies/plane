/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { observer } from "mobx-react";
import useSWR from "swr";
import { CalendarOutline, ChevronLeftOutline, ChevronRightOutline } from "@makeplane/propel/icons";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import type { TIssue } from "@plane/types";
import { cn, getDate } from "@plane/utils";
import { IssuePeekOverview } from "@/components/issues/peek-overview";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUser, useUserProfile } from "@/hooks/store/user";
import { UserService } from "@/services/user.service";
import { SectionPage } from "../section-page";

const userService = new UserService();
const PAGE = 100;

/** All open tasks of the person, over all spaces */
const fetchMyTasks = async (workspaceSlug: string, userId: string) => {
  const tasks: TIssue[] = [];
  for (let page = 0; page < 10; page += 1) {
    // oxlint-disable-next-line no-await-in-loop -- each page tells if there is another
    const response = await userService.getUserProfileIssues(workspaceSlug, userId, {
      assignees: userId,
      per_page: PAGE,
      cursor: `${PAGE}:${page}:0`,
    });
    tasks.push(...(response.results as TIssue[]));
    if (!response.next_page_results) break;
  }
  return tasks;
};

export const PlannerPage = observer(function PlannerPage({ workspaceSlug }: { workspaceSlug: string }) {
  const { data: user } = useUser();
  const { data: profile } = useUserProfile();
  const { getStateById } = useProjectState();
  const { peekIssue, setPeekIssue } = useIssueDetail();
  const [view, setView] = useState<"week" | "month">("week");
  const [date, setDate] = useState(() => startOfDay(new Date()));
  const { data: tasks, error } = useSWR(
    // A closed task window reloads the tasks, so a changed date moves at once
    user?.id && !peekIssue ? `PLIVIX_PLANNER_${workspaceSlug}_${user.id}` : null,
    () => fetchMyTasks(workspaceSlug, user?.id ?? ""),
    { keepPreviousData: true }
  );

  const weekStartsOn = (profile?.start_of_the_week ?? 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const start = startOfWeek(view === "week" ? date : startOfMonth(date), { weekStartsOn });
  const end = endOfWeek(view === "week" ? date : endOfMonth(date), { weekStartsOn });
  const days = Array.from({ length: differenceInCalendarDays(end, start) + 1 }, (_, index) => addDays(start, index));
  const move = (step: number) => setDate(view === "week" ? addDays(date, step * 7) : addMonths(date, step));

  const isDone = (task: TIssue) => ["completed", "cancelled"].includes(getStateById(task.state_id)?.group ?? "");
  const open = (tasks ?? []).filter((task) => !isDone(task));
  const today = startOfDay(new Date());
  const backlog = [
    { title: "Overdue", tasks: open.filter(({ target_date }) => (getDate(target_date) ?? today) < today) },
    { title: "No date", tasks: open.filter(({ target_date, start_date }) => !target_date && !start_date) },
  ];
  const onDay = (day: Date) =>
    (tasks ?? []).filter((task) => {
      const to = getDate(task.target_date) ?? getDate(task.start_date);
      const from = getDate(task.start_date) ?? to;
      return !!from && !!to && startOfDay(from) <= day && startOfDay(to) >= day;
    });

  const renderTask = (task: TIssue) => (
    <button
      key={task.id}
      type="button"
      onClick={() => task.project_id && setPeekIssue({ workspaceSlug, projectId: task.project_id, issueId: task.id })}
      className={cn(
        "flex w-full items-center gap-1.5 rounded-md border border-l-[3px] border-subtle bg-surface-1 px-2 py-1.5 text-left text-caption-md-medium text-primary outline-none hover:border-strong focus-visible:ring-2 focus-visible:ring-accent-strong",
        isDone(task) && "text-tertiary line-through"
      )}
      style={{ borderLeftColor: getStateById(task.state_id)?.color }}
    >
      <span className={view === "week" ? "line-clamp-3" : "truncate"}>{task.name}</span>
    </button>
  );

  return (
    <SectionPage
      icon={<CalendarOutline className="size-4 text-tertiary" />}
      title="Planner"
      actions={
        <>
          <div className="flex rounded-md bg-layer-1 p-0.5">
            {(["week", "month"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-caption-md-medium text-tertiary capitalize",
                  view === option && "bg-surface-1 text-primary shadow-raised-100"
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="md" stretch="auto" label="Today" onClick={() => setDate(today)} />
        </>
      }
    >
      <IssuePeekOverview />
      <div className="flex min-h-full">
        <aside
          aria-label="Tasks to plan"
          className="hidden w-64 shrink-0 flex-col gap-5 border-r border-subtle p-3 lg:flex"
        >
          {backlog.map(({ title, tasks: items }) => (
            <section key={title} className="flex flex-col gap-1.5">
              <h2 className="text-caption-md-semibold text-secondary">
                {title} <span className="font-normal text-tertiary">{items.length}</span>
              </h2>
              {items.slice(0, 30).map(renderTask)}
              {!items.length && <p className="text-caption-md-regular text-placeholder">Nothing here</p>}
            </section>
          ))}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-11 items-center gap-1 border-b border-subtle px-3">
            <IconButton
              variant="ghost"
              size="sm"
              icon={<Icon icon={ChevronLeftOutline} />}
              aria-label="Earlier"
              onClick={() => move(-1)}
            />
            <IconButton
              variant="ghost"
              size="sm"
              icon={<Icon icon={ChevronRightOutline} />}
              aria-label="Later"
              onClick={() => move(1)}
            />
            <span className="pl-1 text-body-xs-semibold text-primary">{format(date, "MMMM yyyy")}</span>
            {error && <span className="text-caption-md-regular text-danger-primary">Tasks could not be loaded.</span>}
          </div>
          <div className="flex-1 overflow-x-auto">
            <div
              className={cn(
                "grid min-h-full grid-cols-1 md:min-w-[760px] md:grid-cols-7",
                view === "month" && "auto-rows-fr"
              )}
            >
              {days.map((day) => (
                <section
                  key={day.toISOString()}
                  aria-label={format(day, "EEEE d MMMM")}
                  className={cn(
                    "flex min-h-16 flex-col gap-1 border-b border-subtle p-1.5 md:border-r",
                    view === "month" ? "md:min-h-28" : "md:min-h-[60vh]",
                    view === "month" && !isSameMonth(day, date) && "bg-layer-1"
                  )}
                >
                  <h3 className="flex items-center gap-1.5 px-1 text-caption-md-medium text-tertiary">
                    <span className={cn(view === "month" && "md:hidden")}>{format(day, "EEE")}</span>
                    <span
                      className={cn(
                        "grid size-6 place-items-center rounded-full text-secondary",
                        isToday(day) && "bg-accent-primary text-on-color"
                      )}
                    >
                      {format(day, "d")}
                    </span>
                  </h3>
                  {onDay(day).map(renderTask)}
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SectionPage>
  );
});
