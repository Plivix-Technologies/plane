/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { DocsPage } from "@/components/plivix/docs/docs-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <DocsPage workspaceSlug={params.workspaceSlug} />;
}
