/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
// plane imports
import { ETabIndices } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { EmojiPicker } from "@plane/blocks/emoji-icon-picker";
import { CloseOutline } from "@makeplane/propel/icons";
// plane types
import type { IProject } from "@plane/types";
// plane ui
import { getTabIndex } from "@plane/utils";
// components
import { SpaceAvatar } from "@/components/plivix/space-avatar";

type Props = {
  handleClose: () => void;
  isMobile?: boolean;
  handleFormOnChange?: () => void;
  isClosable?: boolean;
  handleTemplateSelect?: () => void;
  showActionButtons?: boolean;
};

function ProjectCreateHeader(props: Props) {
  const { handleClose, isMobile = false, handleFormOnChange, isClosable = true } = props;
  const { watch, control, setValue } = useFormContext<IProject>();
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const { getIndex } = getTabIndex(ETabIndices.PROJECT_CREATE, isMobile);

  return (
    <div className="flex flex-col gap-4 px-3 pt-2">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-h5-semibold text-primary">Create a space</h2>
          <p className="pt-1 text-body-sm-regular text-secondary">
            A space holds the folders, lists and tasks of a team, a client or a kind of work.
          </p>
        </div>
        {isClosable && (
          <button
            type="button"
            aria-label={t("close")}
            onClick={handleClose}
            tabIndex={getIndex("close")}
            className="grid size-7 shrink-0 place-items-center rounded-md text-secondary hover:bg-layer-1-hover"
          >
            <CloseOutline className="size-4" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Controller
          name="logo_props"
          control={control}
          render={({ field: { value, onChange } }) => (
            <EmojiPicker
              iconType="material"
              isOpen={isOpen}
              handleToggle={(val: boolean) => setIsOpen(val)}
              className="flex items-center justify-center"
              buttonClassName="flex items-center justify-center"
              label={
                <span className="grid h-11 w-11 place-items-center rounded-md border border-subtle bg-layer-2">
                  <SpaceAvatar name={watch("name") || "Space"} logo={value} size={28} />
                </span>
              }
              onChange={(val: any) => {
                let logoValue = {};

                if (val?.type === "emoji")
                  logoValue = {
                    value: val.value,
                  };
                else if (val?.type === "icon") logoValue = val.value;

                const newLogoProps = {
                  in_use: val?.type,
                  [val?.type]: logoValue,
                };
                setValue("logo_props", newLogoProps, {
                  shouldDirty: true,
                });
                onChange(newLogoProps);
                handleFormOnChange?.();
                setIsOpen(false);
              }}
              defaultIconColor={value?.in_use && value.in_use === "icon" ? value.icon?.color : undefined}
              defaultOpen={value?.in_use && value.in_use === "emoji" ? "emoji" : "icon"}
            />
          )}
        />
        <span className="text-body-sm-medium text-secondary">Icon and name</span>
      </div>
    </div>
  );
}

export default ProjectCreateHeader;
