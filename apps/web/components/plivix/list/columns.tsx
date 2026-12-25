/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import type { IIssueDisplayProperties } from "@plane/types";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useProject } from "@/hooks/store/use-project";
import { useIsPhone } from "../use-is-phone";

export type TListColumnKey =
  | "assignee"
  | "start_date"
  | "due_date"
  | "priority"
  | "state"
  | "modules"
  | "cycle"
  | "estimate";

type TListColumn = { key: TListColumnKey; label: string; width: number };

const COLUMNS: TListColumn[] = [
  { key: "assignee", label: "Assignee", width: 104 },
  { key: "start_date", label: "Start date", width: 124 },
  { key: "due_date", label: "Due date", width: 124 },
  { key: "priority", label: "Priority", width: 112 },
  { key: "state", label: "Status", width: 136 },
  { key: "modules", label: "Lists", width: 132 },
  { key: "cycle", label: "Sprint", width: 132 },
  { key: "estimate", label: "Estimate", width: 104 },
];

/** Room for the name of a task, and for the menu at the end of its row */
const NAME_WIDTH = 300;
const MENU_WIDTH = 72;

type TListLayout = { columns: TListColumn[]; isPhone: boolean };

const ListColumnsContext = createContext<TListLayout>({ columns: COLUMNS, isPhone: false });
export const useListColumns = () => useContext(ListColumnsContext);

type Props = {
  displayProperties: IIssueDisplayProperties | undefined;
  groupBy: string | null | undefined;
  children: ReactNode;
};

/** Decides once for a whole list which columns it has, so the titles and all rows line up. */
export const ListColumnsProvider = observer(function ListColumnsProvider({
  displayProperties,
  groupBy,
  children,
}: Props) {
  const params = useParams();
  const projectId = params.projectId?.toString();
  const { getProjectById } = useProject();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();
  const isPhone = useIsPhone();
  const space = getProjectById(projectId);
  const shown = COLUMNS.filter(({ key }) => {
    if (!displayProperties?.[key]) return false;
    // The status is the title of the group
    if (key === "state") return groupBy !== "state";
    // Inside a list or a sprint, every task would show the same one
    if (key === "modules") return !!space?.module_view && !params.moduleId;
    if (key === "cycle") return !!space?.cycle_view && !params.cycleId;
    if (key === "estimate") return !!projectId && areEstimateEnabledByProjectId(projectId);
    return true;
  })
    .map(({ key }) => key)
    .join();
  const layout = useMemo(
    () => ({ columns: isPhone ? [] : COLUMNS.filter(({ key }) => shown.split(",").includes(key)), isPhone }),
    [shown, isPhone]
  );
  const minWidth = isPhone
    ? undefined
    : layout.columns.reduce((total, { width }) => total + width, NAME_WIDTH + MENU_WIDTH);

  return (
    <ListColumnsContext.Provider value={layout}>
      <div className="flex min-h-full flex-col pb-10" style={{ minWidth }}>
        {children}
      </div>
    </ListColumnsContext.Provider>
  );
});

/** The titles above the tasks of a group */
export function ListColumnTitles() {
  const { columns, isPhone } = useListColumns();
  if (isPhone) return null;
  return (
    <div className="flex h-7 items-center text-caption-md-regular text-tertiary">
      <span className="min-w-0 flex-1 pl-5.5">Name</span>
      {columns.map(({ key, label, width }) => (
        <span key={key} className="shrink-0 truncate px-2" style={{ width }}>
          {label}
        </span>
      ))}
      <span className="w-8 shrink-0" />
    </div>
  );
}
