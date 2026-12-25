/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { GoalPage } from "@/components/plivix/goals/goal-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <GoalPage workspaceSlug={params.workspaceSlug} goalId={params.goalId} />;
}
