/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { observer } from "mobx-react";
import Link from "next/link";
import { FolderOutline, ListOutline } from "@makeplane/propel/icons";
import type { TIssue } from "@plane/types";
import { useProject } from "@/hooks/store/use-project";
import { SpaceAvatar } from "../space-avatar";
import { useHierarchy } from "../use-hierarchy";

type Props = { workspaceSlug: string; task: TIssue; onLeave?: () => void };

/** Where a task is: its space, folder and list. */
export const TaskLocation = observer(function TaskLocation({ workspaceSlug, task, onLeave }: Props) {
  const { getProjectById } = useProject();
  const { folders, lists } = useHierarchy(workspaceSlug);
  const space = getProjectById(task.project_id);
  const list = lists.find(({ id }) => task.module_ids?.includes(id));
  const folder = folders.find(({ id }) => id === list?.folder_id);
  if (!space) return null;

  const base = `/${workspaceSlug}/projects/${space.id}`;
  const crumb = "flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1";
  return (
    <nav aria-label="Task location" className="flex min-w-0 items-center text-body-xs-regular text-secondary">
      <Link href={`${base}/issues`} onClick={onLeave} className={`${crumb} hover:bg-layer-transparent-hover`}>
        <SpaceAvatar id={space.id} name={space.name} logo={space.logo_props} size={16} />
        <span className="truncate">{space.name}</span>
      </Link>
      {folder && (
        <>
          <span className="hidden text-placeholder sm:inline">/</span>
          <span className={`${crumb} max-sm:hidden`}>
            <FolderOutline className="size-3.5 shrink-0 text-tertiary" />
            <span className="truncate">{folder.name}</span>
          </span>
        </>
      )}
      {list && (
        <>
          <span className="text-placeholder">/</span>
          <Link
            href={`${base}/modules/${list.id}`}
            onClick={onLeave}
            className={`${crumb} hover:bg-layer-transparent-hover`}
          >
            <ListOutline className="size-3.5 shrink-0 text-tertiary" />
            <span className="truncate">{list.name}</span>
          </Link>
        </>
      )}
    </nav>
  );
});
