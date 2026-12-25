/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ReactNode } from "react";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageHead } from "@/components/core/page-title";
import { SectionHeader } from "./header/section-header";

type Props = { icon: ReactNode; title: string; actions?: ReactNode; children: ReactNode };

export function SectionPage({ icon, title, actions, children }: Props) {
  return (
    <>
      <PageHead title={title} />
      <AppHeader
        header={
          <SectionHeader icon={icon} title={title}>
            {actions}
          </SectionHeader>
        }
      />
      <ContentWrapper>
        <div className="vertical-scrollbar scrollbar-md size-full overflow-y-auto">{children}</div>
      </ContentWrapper>
    </>
  );
}
