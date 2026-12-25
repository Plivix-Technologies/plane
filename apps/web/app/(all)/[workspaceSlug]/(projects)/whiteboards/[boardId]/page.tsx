/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { WhiteboardPage } from "@/components/plivix/whiteboards/whiteboard-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <WhiteboardPage workspaceSlug={params.workspaceSlug} boardId={params.boardId} />;
}
