/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { PresentationOutline } from "@makeplane/propel/icons";
import { useAppRouter } from "@/hooks/use-app-router";
import { whiteboardService } from "@/services/whiteboard.service";
import { SectionPage } from "../section-page";
import { useWhiteboards } from "./use-whiteboards";
import { WhiteboardMenu } from "./whiteboard-menu";

const Board = lazy(() => import("./board"));

type Props = { workspaceSlug: string; boardId: string };

export const WhiteboardPage = observer(function WhiteboardPage({ workspaceSlug, boardId }: Props) {
  const router = useAppRouter();
  const { boards, error: listError } = useWhiteboards(workspaceSlug);
  const board = boards?.find(({ id }) => id === boardId);
  // Loaded once each time that the board is opened. From then on, the board itself asks for changes.
  const { data: scene, error } = useSWR(
    board ? `PLIVIX_WHITEBOARD_${boardId}` : null,
    () => whiteboardService.scene<OrderedExcalidrawElement>(workspaceSlug, boardId, 0),
    { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false, dedupingInterval: 0 }
  );

  const message = () => {
    if (listError || error) return "The whiteboard could not be loaded. Check your connection.";
    if (boards && !board) return "This whiteboard is not there anymore, or it is private.";
    return "Loading…";
  };
  const waiting = <p className="p-5 text-body-xs-regular text-secondary">{message()}</p>;

  return (
    <SectionPage
      icon={<PresentationOutline className="size-4 text-tertiary" />}
      title={board?.name ?? "Whiteboards"}
      actions={
        board && (
          <WhiteboardMenu
            workspaceSlug={workspaceSlug}
            board={board}
            onDeleted={() => router.push(`/${workspaceSlug}/whiteboards`)}
          />
        )
      }
    >
      {board && scene ? (
        <Suspense fallback={waiting}>
          <Board key={boardId} workspaceSlug={workspaceSlug} boardId={boardId} name={board.name} scene={scene} />
        </Suspense>
      ) : (
        waiting
      )}
    </SectionPage>
  );
});
