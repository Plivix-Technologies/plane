/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { ArrowNarrowLeftOutline } from "@makeplane/propel/icons";
import { useParams } from "react-router";
// plane imports
import { useTranslation } from "@plane/i18n";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";

export function WorkspaceSettingsSidebarHeader() {
  const router = useAppRouter();
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();

  return (
    <div className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2">
      <IconButton
        variant="ghost"
        size="sm"
        icon={<Icon icon={ArrowNarrowLeftOutline} size="sm" />}
        aria-label={t("back_to_workspace")}
        onClick={() => router.push(`/${workspaceSlug}/`)}
      />
      <h1 className="truncate text-h6-semibold">All settings</h1>
    </div>
  );
}
