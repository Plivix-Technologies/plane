/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

export type TWhiteboard = {
  id: string;
  name: string;
  /** Only who made it sees a private board */
  is_private: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type TWhiteboardData = Partial<Pick<TWhiteboard, "name" | "is_private">>;

/** What changed on a board after a revision */
export type TSceneChanges<TElement> = {
  revision: number;
  elements: TElement[];
  /** The uploaded picture of each file id in the drawing */
  files: Record<string, string>;
};

class WhiteboardService extends APIService {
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

  private url = (slug: string, id?: string) => `/api/workspaces/${slug}/whiteboards/${id ? `${id}/` : ""}`;

  boards = (slug: string) => this.send<TWhiteboard[]>(this.get(this.url(slug)));

  create = (slug: string, data: TWhiteboardData) => this.send<TWhiteboard>(this.post(this.url(slug), data));

  update = (slug: string, id: string, data: TWhiteboardData) =>
    this.send<TWhiteboard>(this.patch(this.url(slug, id), data));

  remove = (slug: string, id: string) => this.send<void>(this.delete(this.url(slug, id)));

  scene = <TElement>(slug: string, id: string, after: number) =>
    this.send<TSceneChanges<TElement>>(this.get(`${this.url(slug, id)}scene/`, { params: { after } }));

  saveScene = <TElement>(
    slug: string,
    id: string,
    data: { after: number; elements: readonly TElement[]; files: Record<string, string> }
  ) => this.send<TSceneChanges<TElement>>(this.post(`${this.url(slug, id)}scene/`, data));
}

export const whiteboardService = new WhiteboardService();
