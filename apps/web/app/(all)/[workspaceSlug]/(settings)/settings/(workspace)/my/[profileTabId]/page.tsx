/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Suspense } from "react";
import { observer } from "mobx-react";
import { Navigate } from "react-router";
import { PROFILE_SETTINGS, PROFILE_SETTINGS_TABS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { LogoSpinner } from "@/components/common/logo-spinner";
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { PROFILE_SETTINGS_PAGES_MAP } from "@/components/settings/profile/content/pages";
import { useUser } from "@/hooks/store/user";
import type { Route } from "./+types/page";

const spinner = (
  <div className="grid size-full place-items-center">
    <LogoSpinner />
  </div>
);

/** The settings of a person, next to those of the workspace */
const MySettingsPage = observer(function MySettingsPage({ params }: Route.ComponentProps) {
  const { data: currentUser } = useUser();
  const { t } = useTranslation();
  const tab = PROFILE_SETTINGS_TABS.find((key) => key === params.profileTabId);
  if (!tab) return <Navigate to={`/${params.workspaceSlug}/settings/my/general/`} replace />;
  if (!currentUser) return spinner;

  const Content = PROFILE_SETTINGS_PAGES_MAP[tab];
  return (
    <SettingsContentWrapper>
      <PageHead title={t(PROFILE_SETTINGS[tab].i18n_label)} />
      <Suspense fallback={spinner}>
        <Content />
      </Suspense>
    </SettingsContentWrapper>
  );
});

export default MySettingsPage;
