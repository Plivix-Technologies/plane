/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { CaptureUpdateAction, reconcileElements, restoreElements } from "@excalidraw/excalidraw";
import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData, BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { setToast } from "@plane/blocks/toast";
import { EFileAssetType } from "@plane/types";
import { getEditorAssetSrc } from "@plane/utils";
import { FileService } from "@/services/file.service";
import { whiteboardService } from "@/services/whiteboard.service";
import type { TSceneChanges } from "@/services/whiteboard.service";

type TElement = OrderedExcalidrawElement;

/** After the last stroke */
const SAVE_AFTER = 700;
/** How often the board asks what others drew */
const ASK_EVERY = 2500;
/** The server refuses more than 5 MB at once */
const MAX_LETTERS = 2_000_000;

const fileService = new FileService();
const stateOf = (element: TElement) => `${element.version}:${element.versionNonce}`;

/** The first of them that fit in one request */
const firstThatFit = (elements: TElement[]) => {
  let size = 0;
  const end = elements.findIndex((element) => (size += JSON.stringify(element).length) > MAX_LETTERS);
  return end === -1 ? elements : elements.slice(0, Math.max(end, 1));
};

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result as string));
    reader.addEventListener("error", () => reject(new Error("The picture could not be read.")));
    reader.readAsDataURL(blob);
  });

/** Saves what the person draws, and shows what others draw. */
export const useBoardSync = (
  workspaceSlug: string,
  boardId: string,
  api: ExcalidrawImperativeAPI | null,
  first: TSceneChanges<TElement>
) => {
  const [status, setStatus] = useState<"saved" | "saving" | "failed">("saved");
  // The board itself is gone when the page closes, so what is on it is also kept here
  const drawing = useRef<{ elements: readonly TElement[]; files: BinaryFiles }>({ elements: [], files: {} });
  const revision = useRef(first.revision);
  /** What the server has of each element */
  const saved = useRef(new Map(first.elements.map((element) => [element.id, stateOf(element)])));
  /** The upload of each picture, or false when it can't be uploaded */
  const uploads = useRef<Record<string, string | false>>({ ...first.files });
  const shown = useRef(new Set<string>());
  const isBusy = useRef(false);

  const unsaved = useCallback(
    () => drawing.current.elements.filter((element) => saved.current.get(element.id) !== stateOf(element)),
    []
  );

  /** Uploads the pictures that are new on this board */
  const uploadPictures = useCallback(async () => {
    const files: Record<string, string> = {};
    const used = new Set(
      drawing.current.elements.flatMap((element) =>
        element.type === "image" && element.fileId && !element.isDeleted ? [element.fileId as string] : []
      )
    );
    for (const picture of Object.values(drawing.current.files)) {
      if (!used.has(picture.id) || picture.id in uploads.current) continue;
      shown.current.add(picture.id);
      try {
        // oxlint-disable-next-line no-await-in-loop -- one after the other, a phone may have a slow connection
        const blob = await (await fetch(picture.dataURL)).blob();
        // oxlint-disable-next-line no-await-in-loop
        const { asset_id } = await fileService.uploadWorkspaceAsset(
          workspaceSlug,
          { entity_identifier: "", entity_type: EFileAssetType.COMMENT_DESCRIPTION },
          new File([blob], "whiteboard", { type: picture.mimeType })
        );
        uploads.current[picture.id] = asset_id;
        files[picture.id] = asset_id;
      } catch {
        uploads.current[picture.id] = false;
        setToast({
          type: "error",
          title: "The picture could not be saved",
          message: "Others won't see it. Use a PNG, JPG, GIF or WebP picture of at most 5 MB.",
        });
      }
    }
    return files;
  }, [workspaceSlug]);

  const showPictures = useCallback(
    async (files: Record<string, string>) => {
      if (!api) return;
      const missing = Object.entries(files).filter(([id]) => !shown.current.has(id));
      for (const [id] of missing) shown.current.add(id);
      await Promise.all(
        missing.map(async ([id, assetId]) => {
          try {
            const answer = await fetch(getEditorAssetSrc({ assetId, workspaceSlug }) ?? "", { credentials: "include" });
            if (!answer.ok) throw new Error(answer.statusText);
            const blob = await answer.blob();
            const dataURL = await readAsDataUrl(blob);
            api.addFiles([{ id, dataURL, mimeType: blob.type, created: Date.now() } as BinaryFileData]);
          } catch {
            // Tries again the next time that something changes
            shown.current.delete(id);
          }
        })
      );
    },
    [api, workspaceSlug]
  );

  const receive = useCallback(
    (changes: TSceneChanges<TElement>) => {
      revision.current = changes.revision;
      if (!api) return;
      const incoming = changes.elements.filter((element) => saved.current.get(element.id) !== stateOf(element));
      for (const element of incoming) saved.current.set(element.id, stateOf(element));
      if (incoming.length)
        api.updateScene({
          elements: reconcileElements(
            api.getSceneElementsIncludingDeleted(),
            restoreElements(incoming, null) as RemoteExcalidrawElement[],
            api.getAppState()
          ),
          // Undo takes back only what the person drew
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      void showPictures(changes.files);
    },
    [api, showPictures]
  );

  const save = useCallback(async () => {
    const files = await uploadPictures();
    const elements = firstThatFit(unsaved());
    if (!elements.length && !Object.keys(files).length) return;
    setStatus("saving");
    try {
      const sent = elements.map((element) => [element.id, stateOf(element)] as const);
      const changes = await whiteboardService.saveScene(workspaceSlug, boardId, {
        after: revision.current,
        elements,
        files,
      });
      for (const [id, state] of sent) saved.current.set(id, state);
      receive(changes);
      setStatus("saved");
    } catch (error) {
      // The server doesn't know these pictures yet
      for (const id of Object.keys(files)) delete uploads.current[id];
      throw error;
    }
  }, [boardId, receive, unsaved, uploadPictures, workspaceSlug]);

  const sync = useCallback(async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    try {
      if (unsaved().length) await save();
      else receive(await whiteboardService.scene<TElement>(workspaceSlug, boardId, revision.current));
    } catch {
      if (unsaved().length) setStatus("failed");
    } finally {
      isBusy.current = false;
    }
  }, [boardId, receive, save, unsaved, workspaceSlug]);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onChange = useCallback(
    (elements: readonly TElement[], _: unknown, files: BinaryFiles) => {
      drawing.current = { elements, files };
      if (!unsaved().length) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void sync(), SAVE_AFTER);
    },
    [sync, unsaved]
  );

  useEffect(() => {
    if (!api) return;
    void showPictures(first.files);
    const interval = setInterval(() => !document.hidden && void sync(), ASK_EVERY);
    return () => clearInterval(interval);
  }, [api, first, showPictures, sync]);

  const saveLast = useRef(sync);
  saveLast.current = sync;
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved().length) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      clearTimeout(timer.current);
      if (unsaved().length) void saveLast.current();
    };
  }, [unsaved]);

  return { status, onChange };
};
