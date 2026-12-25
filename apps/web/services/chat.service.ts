/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

/** A channel with a name, or a conversation between a few people (`is_direct`) */
export type TChannel = {
  id: string;
  name: string;
  topic: string;
  is_private: boolean;
  is_direct: boolean;
  created_by: string | null;
  last_message_at: string | null;
  member_ids: string[];
  is_member: boolean;
  is_muted: boolean;
  last_read_at: string | null;
  unread: number;
  unread_mentions: number;
};
export type TChannelData = Partial<Pick<TChannel, "name" | "topic" | "is_private" | "member_ids">>;

export type TMessage = {
  id: string;
  channel_id: string;
  parent_id: string | null;
  html: string;
  created_by: string | null;
  created_at: string;
  edited_at: string | null;
  is_deleted: boolean;
  reply_count: number;
  last_reply_at: string | null;
  reactions: { emoji: string; user_ids: string[] }[];
};
/** The newest message first. `before` is where the older ones start. */
export type TMessagePage = { messages: TMessage[]; before: string | null; parent: TMessage | null };

class ChatService extends APIService {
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

  private url = (slug: string, channelId?: string) =>
    `/api/workspaces/${slug}/chat/channels/${channelId ? `${channelId}/` : ""}`;

  channels = (slug: string) => this.send<TChannel[]>(this.get(this.url(slug)));

  createChannel = (slug: string, data: TChannelData) => this.send<TChannel>(this.post(this.url(slug), data));

  updateChannel = (slug: string, id: string, data: TChannelData) =>
    this.send<TChannel>(this.patch(this.url(slug, id), data));

  deleteChannel = (slug: string, id: string) => this.send<void>(this.delete(this.url(slug, id)));

  openDirect = (slug: string, memberIds: string[]) =>
    this.send<TChannel>(this.post(`/api/workspaces/${slug}/chat/direct/`, { member_ids: memberIds }));

  join = (slug: string, id: string) => this.send<TChannel>(this.post(`${this.url(slug, id)}members/`));

  addPeople = (slug: string, id: string, memberIds: string[]) =>
    this.send<TChannel>(this.post(`${this.url(slug, id)}members/`, { member_ids: memberIds }));

  mute = (slug: string, id: string, isMuted: boolean) =>
    this.send<TChannel>(this.patch(`${this.url(slug, id)}members/`, { is_muted: isMuted }));

  leave = (slug: string, id: string) => this.send<void>(this.delete(`${this.url(slug, id)}members/`));

  markRead = (slug: string, id: string, readAt: string) =>
    this.send<void>(this.post(`${this.url(slug, id)}read/`, { read_at: readAt }));

  messages = (slug: string, id: string, params: { thread?: string; before?: string }) =>
    this.send<TMessagePage>(this.get(`${this.url(slug, id)}messages/`, { params }));

  createMessage = (slug: string, id: string, html: string, parentId?: string) =>
    this.send<TMessage>(this.post(`${this.url(slug, id)}messages/`, { html, parent_id: parentId }));

  updateMessage = (slug: string, message: TMessage, html: string) =>
    this.send<TMessage>(this.patch(`${this.url(slug, message.channel_id)}messages/${message.id}/`, { html }));

  deleteMessage = (slug: string, message: TMessage) =>
    this.send<void>(this.delete(`${this.url(slug, message.channel_id)}messages/${message.id}/`));

  react = (slug: string, message: TMessage, emoji: string) =>
    this.send<TMessage>(this.post(`${this.url(slug, message.channel_id)}messages/${message.id}/reactions/`, { emoji }));
}

export const chatService = new ChatService();
