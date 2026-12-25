/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { AnalyticsTab } from "@plane/types";
import { Overview } from "@/components/analytics/overview";
import { ReportsDashboard } from "@/components/plivix/reports/dashboard";
import { WorkItems } from "@/components/analytics/work-items";

/** Plane's tabs, and the dashboard that Plivix adds */
type TAnalyticsTab = Omit<AnalyticsTab, "key"> & { key: AnalyticsTab["key"] | "dashboard" };

export const getAnalyticsTabs = (t: (key: string, params?: Record<string, any>) => string): TAnalyticsTab[] => [
  { key: "dashboard", label: "Dashboard", content: ReportsDashboard, isDisabled: false },
  { key: "overview", label: t("common.overview"), content: Overview, isDisabled: false },
  { key: "work-items", label: t("sidebar.work_items"), content: WorkItems, isDisabled: false },
];
