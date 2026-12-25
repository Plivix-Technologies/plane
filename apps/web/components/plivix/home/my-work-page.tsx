/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { observer } from "mobx-react";
import { TickCircleOutline } from "@makeplane/propel/icons";
import { IssuePeekOverview } from "@/components/issues/peek-overview";
import { SectionPage } from "../section-page";
import { useMyTasks } from "../use-my-tasks";
import { AgendaCard } from "./agenda-card";
import { MyWorkCard } from "./my-work-card";
import { RecentsCard } from "./recents-card";

export const MyWorkPage = observer(function MyWorkPage({ workspaceSlug }: { workspaceSlug: string }) {
  const { tasks, error, isDone, openTask } = useMyTasks(workspaceSlug);
  return (
    <SectionPage icon={<TickCircleOutline className="size-4 text-tertiary" />} title="My Work">
      <IssuePeekOverview />
      <div className="flex min-h-full flex-col gap-3 bg-layer-1 p-3">
        {error && <p className="text-body-xs-regular text-danger-primary">Your tasks could not be loaded.</p>}
        <MyWorkCard tasks={tasks} isDone={isDone} openTask={openTask} className="h-auto min-h-60" />
        <AgendaCard workspaceSlug={workspaceSlug} tasks={tasks} openTask={openTask} className="h-auto min-h-52" />
        <RecentsCard workspaceSlug={workspaceSlug} openTask={openTask} className="h-auto min-h-40" />
      </div>
    </SectionPage>
  );
});
