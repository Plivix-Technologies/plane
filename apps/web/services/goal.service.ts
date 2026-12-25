/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

export type TTargetType = "number" | "money" | "done" | "tasks";
export type TTarget = {
  id: string;
  name: string;
  type: TTargetType;
  /** Such as "visits" or "Rs" */
  unit: string;
  start: number;
  end: number;
  current: number;
  /** For "tasks": the lists whose tasks count */
  list_ids: string[];
  /** From 0 to 1 */
  progress: number;
};
export type TTargetData = Partial<Omit<TTarget, "id" | "progress">>;

export type TGoal = {
  id: string;
  name: string;
  description: string;
  color: string;
  due_date: string | null;
  is_private: boolean;
  is_archived: boolean;
  owner_ids: string[];
  created_by: string | null;
  created_at: string;
  targets: TTarget[];
  /** From 0 to 1: the average of its targets */
  progress: number;
};
export type TGoalData = Partial<
  Pick<TGoal, "name" | "description" | "color" | "due_date" | "is_private" | "is_archived" | "owner_ids">
>;

class GoalService extends APIService {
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

  private url = (slug: string, goalId?: string) => `/api/workspaces/${slug}/goals/${goalId ? `${goalId}/` : ""}`;

  goals = (slug: string) => this.send<TGoal[]>(this.get(this.url(slug)));

  createGoal = (slug: string, data: TGoalData) => this.send<TGoal>(this.post(this.url(slug), data));

  updateGoal = (slug: string, id: string, data: TGoalData) => this.send<TGoal>(this.patch(this.url(slug, id), data));

  deleteGoal = (slug: string, id: string) => this.send<void>(this.delete(this.url(slug, id)));

  createTarget = (slug: string, goalId: string, data: TTargetData) =>
    this.send<TGoal>(this.post(`${this.url(slug, goalId)}targets/`, data));

  updateTarget = (slug: string, goalId: string, id: string, data: TTargetData) =>
    this.send<TGoal>(this.patch(`${this.url(slug, goalId)}targets/${id}/`, data));

  deleteTarget = (slug: string, goalId: string, id: string) =>
    this.send<TGoal>(this.delete(`${this.url(slug, goalId)}targets/${id}/`));
}

export const goalService = new GoalService();
