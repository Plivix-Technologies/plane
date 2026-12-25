/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useState } from "react";
import { orderBy } from "lodash-es";
import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
import { AddOutline, LockOutline, PagesOutline, SearchOutline } from "@makeplane/propel/icons";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { Logo } from "@plane/blocks/emoji-icon-picker";
import { setToast } from "@plane/blocks/toast";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { EPageAccess } from "@plane/types";
import type { TPage } from "@plane/types";
import { calculateTimeAgo } from "@plane/utils";
import { useMember } from "@/hooks/store/use-member";
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import { ProjectPageService } from "@/services/page/project-page.service";
import { SectionPage } from "../section-page";
import { SpaceAvatar } from "../space-avatar";

const pageService = new ProjectPageService();

/** The docs (Plane's pages) of all spaces the person is in. */
export const DocsPage = observer(function DocsPage({ workspaceSlug }: { workspaceSlug: string }) {
  const router = useAppRouter();
  const { joinedProjectIds, getPartialProjectById } = useProject();
  const { getUserDetails } = useMember();
  const { allowPermissions } = useUserPermissions();
  const [search, setSearch] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const spaces = joinedProjectIds.flatMap((id) => getPartialProjectById(id) ?? []).filter((space) => space.page_view);
  const editable = spaces.filter((space) =>
    allowPermissions(
      [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      EUserPermissionsLevel.PROJECT,
      workspaceSlug,
      space.id
    )
  );
  const { data: docs, error } = useSWR(
    spaces.length ? `PLIVIX_DOCS_${workspaceSlug}_${spaces.map(({ id }) => id).join()}` : null,
    async () => {
      const perSpace = await Promise.all(
        spaces.map(async (space) => {
          const pages = await pageService.fetchAll(workspaceSlug, space.id);
          return pages.filter((page) => !page.archived_at).map((page) => ({ page, space }));
        })
      );
      return orderBy(perSpace.flat(), ({ page }) => Number(new Date(page.updated_at ?? 0)), "desc");
    }
  );
  const shown = docs?.filter(({ page }) => (page.name ?? "").toLowerCase().includes(search.trim().toLowerCase()));

  const create = async (spaceId: string) => {
    setIsCreating(true);
    try {
      const data: Partial<TPage> = { access: EPageAccess.PUBLIC };
      const page = await pageService.create(workspaceSlug, spaceId, data);
      router.push(`/${workspaceSlug}/projects/${spaceId}/pages/${page.id}`);
    } catch {
      setToast({ type: "error", title: "Doc not created", message: "Check your connection and try again." });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <SectionPage
      icon={<PagesOutline className="size-4 text-tertiary" />}
      title="Docs"
      actions={
        editable.length > 0 && (
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  icon={<Icon icon={AddOutline} />}
                  label="Doc"
                  loading={isCreating}
                />
              }
            />
            <MenuContent side="bottom" align="end">
              {editable.map((space) => (
                <MenuItem
                  key={space.id}
                  icon={<SpaceAvatar id={space.id} name={space.name} logo={space.logo_props} size={16} />}
                  label={space.name}
                  onClick={() => void create(space.id)}
                />
              ))}
            </MenuContent>
          </Menu>
        )
      }
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 md:p-8">
        <label className="flex h-9 w-full items-center gap-2 rounded-md border border-subtle-1 px-3 focus-within:border-accent-strong md:max-w-xs">
          <SearchOutline className="size-4 shrink-0 text-placeholder" />
          <span className="sr-only">Search docs</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search docs"
            className="min-w-0 flex-1 bg-transparent text-body-xs-regular text-primary outline-none placeholder:text-placeholder"
          />
        </label>
        {error && <p className="text-body-xs-regular text-danger-primary">Docs could not be loaded.</p>}
        {(shown?.length === 0 || spaces.length === 0) && (
          <p className="py-10 text-center text-body-xs-regular text-tertiary">
            {search ? "No doc has this name." : "No docs yet. Write plans, notes and guides here."}
          </p>
        )}
        {!!shown?.length && (
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-subtle text-caption-md-medium text-tertiary">
              <tr>
                <th className="py-2 pl-2 font-medium">Name</th>
                <th className="hidden w-44 py-2 font-medium sm:table-cell">Location</th>
                <th className="hidden w-40 py-2 font-medium md:table-cell">Created by</th>
                <th className="w-32 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ page, space }) => (
                <tr
                  key={page.id}
                  className="border-b border-subtle text-body-xs-regular hover:bg-layer-transparent-hover"
                >
                  <td>
                    <Link
                      href={`/${workspaceSlug}/projects/${space.id}/pages/${page.id}`}
                      className="flex h-10 items-center gap-2 pl-2 text-body-xs-medium text-primary"
                    >
                      {page.logo_props?.in_use ? (
                        <Logo logo={page.logo_props} size={16} />
                      ) : (
                        <PagesOutline className="size-4 shrink-0 text-tertiary" />
                      )}
                      <span className="truncate">{page.name || "Untitled"}</span>
                      {page.access === EPageAccess.PRIVATE && (
                        <LockOutline aria-label="Private" className="size-3.5 shrink-0 text-placeholder" />
                      )}
                    </Link>
                  </td>
                  <td className="hidden sm:table-cell">
                    <span className="flex items-center gap-1.5 text-secondary">
                      <SpaceAvatar id={space.id} name={space.name} logo={space.logo_props} size={16} />
                      <span className="truncate">{space.name}</span>
                    </span>
                  </td>
                  <td className="hidden truncate text-secondary md:table-cell">
                    {getUserDetails(page.owned_by ?? "")?.display_name}
                  </td>
                  <td className="truncate text-tertiary">{page.updated_at && calculateTimeAgo(page.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </SectionPage>
  );
});
