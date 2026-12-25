/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PlannerPage } from "@/components/plivix/planner/planner-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <PlannerPage workspaceSlug={params.workspaceSlug} />;
}
