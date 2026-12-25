/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Outlet } from "react-router";
import { EIssuesStoreType } from "@plane/types";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { TasksHeader } from "@/components/plivix/header/tasks-header";

export default function ProjectViewIssuesLayout() {
  return (
    <>
      <AppHeader
        header={<TasksHeader storeType={EIssuesStoreType.PROJECT_VIEW} />}
        rowClassName="h-auto px-0!"
        hasBackButton
      />
      <ContentWrapper>
        <Outlet />
      </ContentWrapper>
    </>
  );
}
