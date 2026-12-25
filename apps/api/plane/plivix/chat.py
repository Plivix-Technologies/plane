# SPDX-License-Identifier: AGPL-3.0-only

"""Chat: channels, conversations between a few people, replies and reactions."""

import hashlib
from collections import defaultdict

from bs4 import BeautifulSoup
from django.db import transaction
from django.db.models import Count, F, Max, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission
from plane.app.views.base import BaseAPIView
from plane.db.models import Workspace, WorkspaceMember
from plane.utils.content_validator import validate_html_content

from .chat_push import mentions_in, people_in, push_message
from .models import Channel, ChannelMember, Message, MessageReaction

EVERYONE = [ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST]
PAGE_SIZE = 40
MAX_HTML = 20_000
MAX_PEOPLE = 10


class ChannelSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=80)
    member_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False, max_length=500)

    class Meta:
        model = Channel
        fields = ["name", "topic", "is_private", "member_ids"]

    def validate_name(self, value):
        """Names are written like #web-design, so that they look the same everywhere."""
        name = "-".join(value.strip().lstrip("#").lower().split())
        if not name:
            raise serializers.ValidationError("Write a name.")
        taken = Channel.objects.filter(workspace=self.context["workspace"], name=name, direct_key=None)
        if self.instance:
            taken = taken.exclude(pk=self.instance.pk)
        # A private channel must not show itself through this message
        if taken.filter(Q(is_private=False) | Q(members__user=self.context["request"].user)).exists():
            raise serializers.ValidationError("There is already a channel with this name.")
        return name


def role_of(user, slug):
    return WorkspaceMember.objects.filter(workspace__slug=slug, member=user, is_active=True).values_list(
        "role", flat=True
    )[0]


def visible_channels(user, slug):
    seen = Q(pk__in=ChannelMember.objects.filter(user=user).values("channel_id"))
    if role_of(user, slug) != ROLE.GUEST.value:
        seen |= Q(is_private=False, direct_key=None)
    return Channel.objects.filter(seen, workspace__slug=slug)


def add_people(channel, ids):
    ChannelMember.objects.bulk_create(
        [ChannelMember(channel=channel, user_id=user_id) for user_id in ids], ignore_conflicts=True
    )


def channel_rows(channels, user):
    """What the sidebar shows of each channel, without a query for every one."""
    channels = list(channels)
    ids = [channel.id for channel in channels]
    people = defaultdict(list)
    mine = {}
    for member in ChannelMember.objects.filter(channel_id__in=ids).order_by("id"):
        people[member.channel_id].append(member.user_id)
        if member.user_id == user.id:
            mine[member.channel_id] = member
    unread = {
        channel_id: (total, mentions)
        for channel_id, total, mentions in Message.objects.filter(
            channel_id__in=ids,
            channel__members__user=user,
            created_at__gt=F("channel__members__last_read_at"),
            is_deleted=False,
        )
        .exclude(created_by=user)
        .order_by()
        .values_list("channel_id")
        .annotate(total=Count("id"), mentions=Count("id", filter=Q(mentions__contains=[str(user.id)])))
    }
    return [
        {
            "id": channel.id,
            "name": channel.name,
            "topic": channel.topic,
            "is_private": channel.is_private,
            "is_direct": channel.direct_key is not None,
            "created_by": channel.created_by_id,
            "last_message_at": channel.last_message_at,
            "member_ids": people[channel.id],
            "is_member": channel.id in mine,
            "is_muted": channel.id in mine and mine[channel.id].is_muted,
            "last_read_at": mine[channel.id].last_read_at if channel.id in mine else None,
            "unread": unread.get(channel.id, (0, 0))[0],
            "unread_mentions": unread.get(channel.id, (0, 0))[1],
        }
        for channel in channels
    ]


def message_rows(messages):
    messages = list(
        messages.annotate(
            reply_count=Count("replies", filter=Q(replies__is_deleted=False)),
            last_reply_at=Max("replies__created_at", filter=Q(replies__is_deleted=False)),
        ).order_by("-created_at", "-id")
    )
    reactions = defaultdict(lambda: defaultdict(list))
    for reaction in MessageReaction.objects.filter(message__in=messages):
        reactions[reaction.message_id][reaction.emoji].append(reaction.user_id)
    return [
        {
            "id": message.id,
            "channel_id": message.channel_id,
            "parent_id": message.parent_id,
            "html": message.html,
            "created_by": message.created_by_id,
            "created_at": message.created_at,
            "edited_at": message.edited_at,
            "is_deleted": message.is_deleted,
            "reply_count": message.reply_count,
            "last_reply_at": message.last_reply_at,
            "reactions": [{"emoji": emoji, "user_ids": ids} for emoji, ids in reactions[message.id].items()],
        }
        for message in messages
    ]


def clean_html(data):
    html = data.get("html")
    if not isinstance(html, str) or len(html) > MAX_HTML:
        raise ValidationError({"html": "The message is empty or too long."})
    is_valid, _, html = validate_html_content(html)
    soup = BeautifulSoup(html or "", "html.parser")
    if not is_valid or not (soup.get_text(strip=True) or soup.find(["image-component", "mention-component", "img"])):
        raise ValidationError({"html": "The message is empty or too long."})
    return html


def reachable_mentions(channel, html):
    """Someone who is mentioned in an open channel joins it. In a private one, only its members can be mentioned."""
    ids = people_in(channel.workspace, mentions_in(html))
    if not channel.is_private and channel.direct_key is None:
        add_people(channel, ids)
        return ids
    return ids & set(channel.members.values_list("user_id", flat=True))


class ChatView(BaseAPIView):
    def channel(self, slug, pk):
        return get_object_or_404(visible_channels(self.request.user, slug).select_related("workspace"), pk=pk)

    def my_channel(self, slug, pk):
        channel = self.channel(slug, pk)
        if not channel.members.filter(user=self.request.user).exists():
            raise PermissionDenied("Join the channel first.")
        return channel

    def row(self, channel):
        return Response(channel_rows([channel], self.request.user)[0])


class ChannelEndpoint(ChatView):
    @allow_permission(EVERYONE, level="WORKSPACE")
    def get(self, request, slug):
        return Response(channel_rows(visible_channels(request.user, slug), request.user))

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        serializer = ChannelSerializer(data=request.data, context={"workspace": workspace, "request": request})
        serializer.is_valid(raise_exception=True)
        member_ids = serializer.validated_data.pop("member_ids", [])
        with transaction.atomic():
            channel = serializer.save(workspace=workspace, created_by=request.user)
            add_people(channel, people_in(workspace, member_ids) | {request.user.id})
        return Response(channel_rows([channel], request.user)[0], status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def patch(self, request, slug, pk):
        channel = self.my_channel(slug, pk)
        if channel.direct_key:
            raise ValidationError("A conversation has no name of its own.")
        data = {key: request.data[key] for key in ("name", "topic", "is_private") if key in request.data}
        if data.get("is_private", channel.is_private) != channel.is_private:
            self.check_owner(channel)
        context = {"workspace": channel.workspace, "request": request}
        serializer = ChannelSerializer(channel, data=data, partial=True, context=context)
        serializer.is_valid(raise_exception=True)
        return self.row(serializer.save())

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def delete(self, request, slug, pk):
        channel = self.channel(slug, pk)
        if channel.direct_key:
            raise ValidationError("A conversation can't be deleted.")
        self.check_owner(channel)
        channel.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def check_owner(self, channel):
        user = self.request.user
        if channel.created_by_id != user.id and role_of(user, channel.workspace.slug) != ROLE.ADMIN.value:
            raise PermissionDenied("Only the person who made the channel and workspace admins can do this.")


class DirectEndpoint(ChatView):
    """Opens the conversation with these people, and makes it the first time."""

    @allow_permission(EVERYONE, level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        ids = serializers.ListField(child=serializers.UUIDField()).run_validation(request.data.get("member_ids"))
        ids = {*ids, request.user.id}
        if len(ids) > MAX_PEOPLE:
            raise ValidationError({"member_ids": f"Choose at most {MAX_PEOPLE - 1} people, or make a channel."})
        if people_in(workspace, ids) != ids:
            raise ValidationError({"member_ids": "Choose people of this workspace."})
        key = hashlib.sha256(",".join(sorted(map(str, ids))).encode()).hexdigest()
        with transaction.atomic():
            channel, is_new = Channel.objects.get_or_create(
                workspace=workspace, direct_key=key, defaults={"is_private": True, "created_by": request.user}
            )
            if is_new:
                add_people(channel, ids)
        return self.row(channel)


class ChannelMemberEndpoint(ChatView):
    @allow_permission(EVERYONE, level="WORKSPACE")
    def post(self, request, slug, pk):
        """Joins the channel, or adds others to it."""
        channel = self.channel(slug, pk)
        if channel.direct_key:
            raise ValidationError("Start a new conversation to talk with other people.")
        ids = serializers.ListField(child=serializers.UUIDField()).run_validation(
            request.data.get("member_ids", [str(request.user.id)])
        )
        if set(ids) != {request.user.id}:
            self.my_channel(slug, pk)
            if role_of(request.user, slug) == ROLE.GUEST.value:
                raise PermissionDenied("Guests can't add people.")
        add_people(channel, people_in(channel.workspace, ids))
        return self.row(channel)

    @allow_permission(EVERYONE, level="WORKSPACE")
    def patch(self, request, slug, pk):
        is_muted = serializers.BooleanField().run_validation(request.data.get("is_muted"))
        channel = self.my_channel(slug, pk)
        channel.members.filter(user=request.user).update(is_muted=is_muted)
        return self.row(channel)

    @allow_permission(EVERYONE, level="WORKSPACE")
    def delete(self, request, slug, pk):
        channel = self.my_channel(slug, pk)
        if channel.direct_key:
            raise ValidationError("You can't leave a conversation. Mute it instead.")
        channel.members.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ReadEndpoint(ChatView):
    @allow_permission(EVERYONE, level="WORKSPACE")
    def post(self, request, slug, pk):
        """Marks as read up to the newest message that the person has seen, not one that came in since."""
        channel = self.my_channel(slug, pk)
        read_at = serializers.DateTimeField().run_validation(request.data.get("read_at"))
        channel.members.filter(user=request.user, last_read_at__lt=read_at).update(
            last_read_at=min(read_at, timezone.now())
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class MessageEndpoint(ChatView):
    def mine(self, channel, pk, or_admin=False):
        message = get_object_or_404(channel.messages, pk=pk, is_deleted=False)
        user = self.request.user
        if message.created_by_id != user.id and not (
            or_admin and not channel.direct_key and role_of(user, channel.workspace.slug) == ROLE.ADMIN.value
        ):
            raise PermissionDenied("This message is from someone else.")
        return message

    @allow_permission(EVERYONE, level="WORKSPACE")
    def get(self, request, slug, channel_id):
        """The newest messages first. `thread` gives the replies to a message, `before` what is older than a message."""
        channel = self.channel(slug, channel_id)
        thread = request.query_params.get("thread")
        before = request.query_params.get("before")
        parent = get_object_or_404(channel.messages, pk=thread) if thread else None
        messages = channel.messages.filter(parent=parent)
        # A deleted message only stays visible when people replied to it
        messages = messages.filter(Q(is_deleted=False) | Q(replies__is_deleted=False)).distinct()
        if before:
            last = get_object_or_404(channel.messages, pk=before)
            messages = messages.filter(
                Q(created_at__lt=last.created_at) | Q(created_at=last.created_at, id__lt=last.id)
            )
        page = list(messages.values_list("id", flat=True)[: PAGE_SIZE + 1])
        rows = message_rows(Message.objects.filter(pk__in=page[:PAGE_SIZE]))
        return Response(
            {
                "messages": rows,
                "before": page[PAGE_SIZE - 1] if len(page) > PAGE_SIZE else None,
                "parent": message_rows(Message.objects.filter(pk=parent.pk))[0] if parent else None,
            }
        )

    @allow_permission(EVERYONE, level="WORKSPACE")
    def post(self, request, slug, channel_id):
        channel = self.channel(slug, channel_id)
        html = clean_html(request.data)
        parent = None
        if request.data.get("parent_id"):
            parent = get_object_or_404(channel.messages, pk=request.data["parent_id"], parent=None, is_deleted=False)
        with transaction.atomic():
            # Writing in an open channel joins it
            add_people(channel, [request.user.id])
            message = Message.objects.create(
                channel=channel,
                parent=parent,
                html=html,
                mentions=[str(user_id) for user_id in reachable_mentions(channel, html)],
                created_by=request.user,
            )
            Channel.objects.filter(pk=channel.pk).update(last_message_at=message.created_at)
            channel.members.filter(user=request.user).update(last_read_at=message.created_at)
        transaction.on_commit(lambda: push_message.delay(str(message.id)))
        return Response(message_rows(Message.objects.filter(pk=message.pk))[0], status=status.HTTP_201_CREATED)

    @allow_permission(EVERYONE, level="WORKSPACE")
    def patch(self, request, slug, channel_id, pk):
        channel = self.my_channel(slug, channel_id)
        message = self.mine(channel, pk)
        message.html = clean_html(request.data)
        message.mentions = [str(user_id) for user_id in reachable_mentions(channel, message.html)]
        message.edited_at = timezone.now()
        message.save()
        return Response(message_rows(Message.objects.filter(pk=message.pk))[0])

    @allow_permission(EVERYONE, level="WORKSPACE")
    def delete(self, request, slug, channel_id, pk):
        message = self.mine(self.channel(slug, channel_id), pk, or_admin=True)
        message.html, message.mentions, message.is_deleted = "", [], True
        message.save()
        message.reactions.all().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ReactionEndpoint(ChatView):
    @allow_permission(EVERYONE, level="WORKSPACE")
    def post(self, request, slug, channel_id, pk):
        """Adds the reaction, or takes it away when the person already gave it."""
        channel = self.my_channel(slug, channel_id)
        message = get_object_or_404(channel.messages, pk=pk, is_deleted=False)
        emoji = serializers.CharField(max_length=50).run_validation(request.data.get("emoji"))
        reaction, is_new = MessageReaction.objects.get_or_create(message=message, user=request.user, emoji=emoji)
        if not is_new:
            reaction.delete()
        return Response(message_rows(Message.objects.filter(pk=message.pk))[0])
