/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createContext, useContext, useMemo, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { AddOutline } from "@makeplane/propel/icons";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import type { IIssueDisplayProperties } from "@plane/types";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import type { TField, TSpaceExtras } from "@/services/plivix.service";
import { FieldDialog } from "../fields/field-dialog";
import { FieldValue } from "../fields/field-value";
import { useSetFieldValue, useSpaceExtras } from "../use-extras";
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
const FIELD_WIDTH = 140;
const NO_FIELDS: TField[] = [];

type TListLayout = {
  columns: TListColumn[];
  isPhone: boolean;
  /** The fields that the space added, after the columns that every list has */
  fields: TField[];
  values: TSpaceExtras["values"];
  addField?: () => void;
};

const ListColumnsContext = createContext<TListLayout>({
  columns: COLUMNS,
  isPhone: false,
  fields: NO_FIELDS,
  values: {},
});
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
  const workspaceSlug = params.workspaceSlug?.toString() ?? "";
  const { data: extras } = useSpaceExtras(workspaceSlug, projectId);
  const { allowPermissions } = useUserPermissions();
  const [isFieldOpen, setIsFieldOpen] = useState(false);
  const canAddField =
    !!projectId &&
    allowPermissions(
      [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      EUserPermissionsLevel.PROJECT,
      workspaceSlug,
      projectId
    );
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
    () => ({
      columns: isPhone ? [] : COLUMNS.filter(({ key }) => shown.split(",").includes(key)),
      isPhone,
      fields: isPhone ? NO_FIELDS : (extras?.fields ?? NO_FIELDS),
      values: extras?.values ?? {},
      addField: canAddField ? () => setIsFieldOpen(true) : undefined,
    }),
    [shown, isPhone, extras, canAddField]
  );
  const minWidth = isPhone
    ? undefined
    : layout.columns.reduce(
        (total, { width }) => total + width,
        NAME_WIDTH + MENU_WIDTH + layout.fields.length * FIELD_WIDTH
      );

  return (
    <ListColumnsContext.Provider value={layout}>
      <div className="flex min-h-full flex-col pb-10" style={{ minWidth }}>
        {children}
      </div>
      {canAddField && (
        <FieldDialog
          workspaceSlug={workspaceSlug}
          projectId={projectId}
          isOpen={isFieldOpen}
          onClose={() => setIsFieldOpen(false)}
        />
      )}
    </ListColumnsContext.Provider>
  );
});

/** The titles above the tasks of a group */
export function ListColumnTitles() {
  const { columns, isPhone, fields, addField } = useListColumns();
  if (isPhone) return null;
  return (
    <div className="flex h-7 items-center text-caption-md-regular text-tertiary">
      <span className="min-w-0 flex-1 pl-5.5">Name</span>
      {columns.map(({ key, label, width }) => (
        <span key={key} className="shrink-0 truncate px-2" style={{ width }}>
          {label}
        </span>
      ))}
      {fields.map(({ id, name }) => (
        <span key={id} className="shrink-0 truncate px-2" style={{ width: FIELD_WIDTH }}>
          {name}
        </span>
      ))}
      <span className="flex w-8 shrink-0 justify-end">
        {addField && (
          <button
            type="button"
            aria-label="Add a column"
            title="Add a column"
            onClick={addField}
            className="grid size-6 place-items-center rounded-md hover:bg-layer-transparent-hover hover:text-primary"
          >
            <AddOutline className="size-4" />
          </button>
        )}
      </span>
    </div>
  );
}

/** Keeps a press on a field from opening the task */
const stopRowClick = (event: MouseEvent) => {
  event.stopPropagation();
  // A web address has to open, everything else must not follow the link of the row
  if (!(event.target as HTMLElement).closest("a[target]")) event.preventDefault();
};

/** What a task has in the fields of its space, one under each title */
export function FieldCells({ issueId, disabled }: { issueId: string; disabled: boolean }) {
  const params = useParams();
  const { fields, values } = useListColumns();
  const setFieldValue = useSetFieldValue(params.workspaceSlug?.toString() ?? "", params.projectId?.toString() ?? "");
  return fields.map((field) => (
    <div
      key={field.id}
      role="presentation"
      onClick={stopRowClick}
      className="flex shrink-0 items-center overflow-hidden px-1"
      style={{ width: FIELD_WIDTH }}
    >
      <FieldValue
        field={field}
        value={values[issueId]?.[field.id]}
        placeholder="–"
        onChange={(value) => void setFieldValue(issueId, field.id, value)}
        disabled={disabled}
      />
    </div>
  ));
}
