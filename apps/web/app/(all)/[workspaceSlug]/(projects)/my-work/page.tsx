/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { MyWorkPage } from "@/components/plivix/home/my-work-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <MyWorkPage workspaceSlug={params.workspaceSlug} />;
}
