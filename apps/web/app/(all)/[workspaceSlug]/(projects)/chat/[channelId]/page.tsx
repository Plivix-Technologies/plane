/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ChatPage } from "@/components/plivix/chat/chat-page";
import type { Route } from "./+types/page";

export default function Page({ params }: Route.ComponentProps) {
  return <ChatPage workspaceSlug={params.workspaceSlug} channelId={params.channelId} />;
}
