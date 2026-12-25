/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { TeamsPage } from "@/components/plivix/teams/teams-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <TeamsPage workspaceSlug={params.workspaceSlug} />;
}
