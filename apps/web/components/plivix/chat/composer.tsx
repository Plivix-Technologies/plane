/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { CommentBox } from "@plane/blocks/comment-box";
import type { EditorRefApi } from "@plane/editor";
import { EFileAssetType, EIssueCommentAccessSpecifier } from "@plane/types";
import { isCommentEmpty } from "@plane/utils";
import { LiteTextEditor } from "@/components/editor/lite-text";
import { IssueCommentToolbar } from "@/components/editor/lite-text/toolbar";
import { useEditorAsset } from "@/hooks/store/use-editor-asset";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { showFailure } from "../form-dialog";

const EMPTY = "<p></p>";

type Props = {
  /** Another id is another text */
  id: string;
  workspaceSlug: string;
  placeholder: string;
  initialValue?: string;
  /** Start writing at once */
  hasFocus?: boolean;
  submitLabel?: string;
  /** Rejecting keeps the text */
  onSubmit: (html: string) => Promise<void>;
};

/** Where a message is written. Enter sends it, Shift and Enter starts a new line. */
export const Composer = observer(function Composer(props: Props) {
  const {
    id,
    workspaceSlug,
    placeholder,
    initialValue = EMPTY,
    submitLabel = "Send",
    hasFocus = false,
    onSubmit,
  } = props;
  const { getWorkspaceBySlug } = useWorkspace();
  const { uploadEditorAsset, duplicateEditorAsset } = useEditorAsset();
  const editorRef = useRef<EditorRefApi>(null);
  const isBusy = useRef(false);
  const [html, setHtml] = useState(initialValue);
  const [isReady, setIsReady] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const isEmpty = isCommentEmpty(html);

  const submit = async () => {
    // A picture that is still on its way would be lost
    if (isEmpty || isBusy.current || !editorRef.current?.isEditorReadyToDiscard()) return;
    isBusy.current = true;
    setIsSending(true);
    try {
      await onSubmit(html);
      editorRef.current?.clearEditor();
      setHtml(EMPTY);
    } catch (error) {
      showFailure(error);
    } finally {
      isBusy.current = false;
      setIsSending(false);
    }
  };

  // The editor keeps the first function that it gets
  const latestSubmit = useRef(submit);
  useEffect(() => {
    latestSubmit.current = submit;
  });

  return (
    <CommentBox
      submitLabel={submitLabel}
      onSubmit={() => void submit()}
      canSubmit={!isEmpty && isReady}
      isSubmitting={isSending}
      toolbar={
        // In a thread and on a phone not all buttons fit, so the one for pictures comes first
        <div className="[&_[role=toolbar]>:last-child]:-order-1">
          <IssueCommentToolbar
            accessSpecifier={EIssueCommentAccessSpecifier.INTERNAL}
            executeCommand={(item) => {
              // @ts-expect-error the same mismatch as in the comments of a task
              editorRef.current?.executeMenuItemCommand({ itemKey: item.itemKey, ...item.extraProps });
            }}
            handleSubmit={() => void submit()}
            isCommentEmpty={isEmpty}
            isSubmitting={isSending}
            showAccessSpecifier={false}
            showSubmitButton={false}
            editorRef={isReady ? editorRef.current : null}
          />
        </div>
      }
      editor={
        <LiteTextEditor
          editable
          ref={editorRef}
          id={id}
          workspaceId={getWorkspaceBySlug(workspaceSlug)?.id ?? ""}
          workspaceSlug={workspaceSlug}
          initialValue={initialValue}
          placeholder={placeholder}
          handleEditorReady={setIsReady}
          onChange={(_json, value) => setHtml(value)}
          onEnterKeyPress={() => void latestSubmit.current()}
          uploadFile={async (blockId, file) => {
            const { asset_id } = await uploadEditorAsset({
              blockId,
              data: { entity_identifier: "", entity_type: EFileAssetType.COMMENT_DESCRIPTION },
              file,
              workspaceSlug,
            });
            return asset_id;
          }}
          duplicateFile={async (assetId) => {
            const { asset_id } = await duplicateEditorAsset({
              assetId,
              entityType: EFileAssetType.COMMENT_DESCRIPTION,
              workspaceSlug,
            });
            return asset_id;
          }}
          autofocus={hasFocus && "end"}
          isSubmitting={isSending}
          variant="none"
          containerClassName="min-h-min max-h-[200px] overflow-y-auto overscroll-contain"
          parentClassName="w-full rounded-none border-0 p-0"
          displayConfig={{ fontSize: "small-font" }}
        />
      }
    />
  );
});
