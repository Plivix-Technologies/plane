/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { GoalsPage } from "@/components/plivix/goals/goals-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <GoalsPage workspaceSlug={params.workspaceSlug} />;
}
