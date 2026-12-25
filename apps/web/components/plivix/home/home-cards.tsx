/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { observer } from "mobx-react";
import { useMyTasks } from "../use-my-tasks";
import { AgendaCard } from "./agenda-card";
import { MyWorkCard } from "./my-work-card";
import { RecentsCard } from "./recents-card";
import { SpacesCard } from "./spaces-card";

export const HomeCards = observer(function HomeCards({ workspaceSlug }: { workspaceSlug: string }) {
  const { tasks, error, isDone, openTask } = useMyTasks(workspaceSlug);
  return (
    <>
      {error && <p className="text-body-xs-regular text-danger-primary">Your tasks could not be loaded.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <RecentsCard workspaceSlug={workspaceSlug} openTask={openTask} />
        <AgendaCard workspaceSlug={workspaceSlug} tasks={tasks} openTask={openTask} />
        <MyWorkCard tasks={tasks} isDone={isDone} openTask={openTask} />
        <SpacesCard workspaceSlug={workspaceSlug} />
      </div>
    </>
  );
});
