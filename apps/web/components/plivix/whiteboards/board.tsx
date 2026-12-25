/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import { escape } from "lodash-es";
import { observer } from "mobx-react";
import { useTheme } from "next-themes";
import {
  CaptureUpdateAction,
  Excalidraw,
  getTextFromElements,
  MainMenu,
  newElementWith,
  restoreElements,
} from "@excalidraw/excalidraw";
// oxlint-disable-next-line import/no-unassigned-import
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawElement, OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { AddWorkItemOutline } from "@makeplane/propel/icons";
import type { TIssue } from "@plane/types";
import { CreateUpdateIssueModal } from "@/components/issues/issue-modal/modal";
import { useProject } from "@/hooks/store/use-project";
import { useAppRouter } from "@/hooks/use-app-router";
import type { TSceneChanges } from "@/services/whiteboard.service";
import { useBoardSync } from "./use-board-sync";

// The fonts come with the app, see `excalidraw-fonts-plugin.ts`
(window as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw/";

const STATUS = { saved: "Saved", saving: "Saving…", failed: "Not saved. Trying again…" };

type Props = {
  workspaceSlug: string;
  boardId: string;
  name: string;
  scene: TSceneChanges<OrderedExcalidrawElement>;
};

/** Loaded only when someone opens a whiteboard, because the drawing library is big. */
const Board = observer(function Board({ workspaceSlug, boardId, name, scene }: Props) {
  const router = useAppRouter();
  const { resolvedTheme } = useTheme();
  const { getPartialProjectById } = useProject();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const { status, onChange } = useBoardSync(workspaceSlug, boardId, api, scene);
  const [selection, setSelection] = useState("");
  /** The shape that becomes a task */
  const [shape, setShape] = useState<{ id: string; text: string } | undefined>();

  /** The selected shapes, with the text that is in them */
  const selected = (): ExcalidrawElement[] => {
    if (!api) return [];
    const { selectedElementIds } = api.getAppState();
    return api
      .getSceneElements()
      .filter(
        (element) =>
          selectedElementIds[element.id] ||
          (element.type === "text" && element.containerId && selectedElementIds[element.containerId])
      );
  };

  const linkToTask = (task: TIssue) => {
    const project = getPartialProjectById(task.project_id);
    if (!api || !shape || !project) return;
    const link = `${window.location.origin}/${workspaceSlug}/browse/${project.identifier}-${task.sequence_id}/`;
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((element) => (element.id === shape.id ? newElementWith(element, { link }) : element)),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  return (
    // The shortcuts of the app, such as C for a new task, are off while the person draws
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="relative size-full max-md:[&_.HintViewer]:hidden! [&_.sidebar-trigger]:hidden!"
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={() => ({ elements: restoreElements(scene.elements, null), scrollToContent: true })}
        onChange={(elements, appState, files) => {
          onChange(elements, appState, files);
          setSelection(Object.keys(appState.selectedElementIds).join());
        }}
        theme={resolvedTheme?.includes("dark") ? "dark" : "light"}
        name={name}
        aiEnabled={false}
        isCollaborating
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- so that the keys of the tools work at once
        autoFocus
        onLinkOpen={(element, event) => {
          const url = element.link && URL.parse(element.link, window.location.origin);
          if (!url || url.origin !== window.location.origin) return;
          event.preventDefault();
          router.push(url.pathname + url.search);
        }}
      >
        <MainMenu>
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
        </MainMenu>
      </Excalidraw>
      <div className="absolute top-20 left-4 z-4 flex h-9 items-center gap-2 md:top-4 md:right-4 md:left-auto">
        {selection && (
          <button
            type="button"
            onClick={() => {
              const [first, ...rest] = selected();
              if (first) setShape({ id: first.id, text: getTextFromElements([first, ...rest], " ").trim() });
            }}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-accent-primary px-3 text-body-xs-medium whitespace-nowrap text-on-color hover:bg-accent-primary-hover"
          >
            <AddWorkItemOutline className="size-4" aria-hidden="true" />
            Create task
          </button>
        )}
        <span role="status" className="px-1 text-caption-md-regular text-tertiary">
          {STATUS[status]}
        </span>
      </div>
      <CreateUpdateIssueModal
        isOpen={!!shape}
        onClose={() => setShape(undefined)}
        // oxlint-disable-next-line typescript/require-await -- the window waits for it
        onSubmit={async (task) => linkToTask(task)}
        data={
          shape && {
            name: shape.text.replace(/\s+/g, " ").slice(0, 255),
            description_html: shape.text.length > 255 ? `<p>${escape(shape.text)}</p>` : "",
          }
        }
      />
    </div>
  );
});

export default Board;
