/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { API_BASE_URL } from "@plane/constants";
import type { TLogoProps } from "@plane/types";
import { APIService } from "@/services/api.service";

/** A folder groups lists (Plane's modules) inside a space (Plane's project). */
export type TFolder = { id: string; name: string; sort_order: number; project_id: string };

export type THierarchyList = {
  id: string;
  name: string;
  project_id: string;
  folder_id: string | null;
  sort_order: number;
  logo_props: TLogoProps;
  total_issues: number;
};

export type THierarchy = { folders: TFolder[]; lists: THierarchyList[] };

export type TTeam = { id: string; name: string; color: string; member_ids: string[] };

/** What a browser gives us to reach it when it is closed */
export type TPushDevice = { endpoint: string; p256dh: string; auth: string };

class PlivixService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private async send<T>(request: Promise<{ data: T }>): Promise<T> {
    try {
      return (await request).data;
    } catch (error) {
      throw (error as { response?: { data?: unknown } })?.response?.data ?? error;
    }
  }

  hierarchy = (slug: string) => this.send<THierarchy>(this.get(`/api/workspaces/${slug}/hierarchy/`));

  createFolder = (slug: string, projectId: string, name: string) =>
    this.send<TFolder>(this.post(`/api/workspaces/${slug}/projects/${projectId}/folders/`, { name }));

  updateFolder = (slug: string, folder: TFolder, data: Partial<TFolder>) =>
    this.send<TFolder>(this.patch(`/api/workspaces/${slug}/projects/${folder.project_id}/folders/${folder.id}/`, data));

  deleteFolder = (slug: string, folder: TFolder) =>
    this.send<void>(this.delete(`/api/workspaces/${slug}/projects/${folder.project_id}/folders/${folder.id}/`));

  moveList = (slug: string, projectId: string, listId: string, folderId: string | null) =>
    this.send<void>(
      this.put(`/api/workspaces/${slug}/projects/${projectId}/modules/${listId}/folder/`, { folder_id: folderId })
    );

  teams = (slug: string) => this.send<TTeam[]>(this.get(`/api/workspaces/${slug}/teams/`));

  createTeam = (slug: string, data: Omit<TTeam, "id">) =>
    this.send<TTeam>(this.post(`/api/workspaces/${slug}/teams/`, data));

  updateTeam = (slug: string, id: string, data: Partial<TTeam>) =>
    this.send<TTeam>(this.patch(`/api/workspaces/${slug}/teams/${id}/`, data));

  deleteTeam = (slug: string, id: string) => this.send<void>(this.delete(`/api/workspaces/${slug}/teams/${id}/`));

  pushKey = () => this.send<{ public_key: string }>(this.get("/api/users/me/push-devices/"));

  addPushDevice = (device: TPushDevice) => this.send<void>(this.post("/api/users/me/push-devices/", device));

  removePushDevice = (endpoint: string) => this.send<void>(this.delete("/api/users/me/push-devices/", { endpoint }));
}

export const plivixService = new PlivixService();
