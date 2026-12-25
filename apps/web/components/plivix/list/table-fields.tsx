/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useParams } from "next/navigation";
import { FieldValue } from "../fields/field-value";
import { useSetFieldValue, useSpaceExtras } from "../use-extras";

const useTableFields = () => {
  const params = useParams();
  const workspaceSlug = params.workspaceSlug?.toString() ?? "";
  const projectId = params.projectId?.toString() ?? "";
  const { data } = useSpaceExtras(workspaceSlug, projectId);
  return { workspaceSlug, projectId, fields: data?.fields ?? [], values: data?.values ?? {} };
};

/** The titles of the space's own fields, at the end of the head of the table */
export function TableFieldTitles() {
  const { fields } = useTableFields();
  return fields.map(({ id, name }) => (
    <th
      key={id}
      className="h-11 w-full max-w-48 min-w-36 truncate border-r-[0.5px] border-b-[0.5px] border-subtle bg-layer-1 px-3 text-left text-body-xs-medium"
      tabIndex={0}
    >
      {name}
    </th>
  ));
}

/** What a task has in the space's own fields, one cell under each title */
export function TableFieldCells({ issueId, disabled }: { issueId: string; disabled: boolean }) {
  const { workspaceSlug, projectId, fields, values } = useTableFields();
  const setFieldValue = useSetFieldValue(workspaceSlug, projectId);
  return fields.map((field) => (
    <td
      key={field.id}
      tabIndex={0}
      className="h-11 max-w-48 min-w-36 overflow-hidden border-r-[0.5px] border-b-[0.5px] border-subtle px-1 text-body-xs-regular"
    >
      <FieldValue
        field={field}
        value={values[issueId]?.[field.id]}
        placeholder="–"
        onChange={(value) => void setFieldValue(issueId, field.id, value)}
        disabled={disabled}
      />
    </td>
  ));
}
