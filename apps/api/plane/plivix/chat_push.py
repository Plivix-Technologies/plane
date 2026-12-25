# SPDX-License-Identifier: AGPL-3.0-only

"""Tells people on their phones and browsers about a new chat message."""

import json

from bs4 import BeautifulSoup
from celery import shared_task
from rest_framework import serializers

from plane.db.models import User, WorkspaceMember
from plane.utils.exception_logger import log_exception

from .models import Message, PushDevice
from .web_push import send

MAX_TEXT = 180


def people_in(workspace, ids):
    return set(
        WorkspaceMember.objects.filter(
            workspace=workspace, member_id__in=ids, is_active=True, member__is_bot=False
        ).values_list("member_id", flat=True)
    )


def mentions_in(html):
    tags = BeautifulSoup(html, "html.parser").find_all("mention-component", attrs={"entity_name": "user_mention"})
    ids = set()
    for tag in tags:
        try:
            ids.add(serializers.UUIDField().to_internal_value(tag.get("entity_identifier")))
        except serializers.ValidationError:
            continue
    return ids


def plain_text(html):
    """A message as one line, for a notification."""
    soup = BeautifulSoup(html, "html.parser")
    names = dict(User.objects.filter(pk__in=mentions_in(html)).values_list("id", "display_name"))
    for tag in soup.find_all("mention-component"):
        name = next(
            (name for user_id, name in names.items() if str(user_id) == tag.get("entity_identifier")), "someone"
        )
        tag.replace_with(f"@{name}")
    line = " ".join(soup.get_text(" ").split()) or "sent a picture"
    return line if len(line) <= MAX_TEXT else f"{line[: MAX_TEXT - 1]}…"


def people_to_tell(message):
    """In a conversation everyone, in a channel those who are mentioned, and in a thread those who took part."""
    channel = message.channel
    members = channel.members.filter(is_muted=False, user__is_active=True).exclude(user=message.created_by)
    if channel.direct_key is None:
        ids = set(message.mentions)
        if message.parent:
            ids.add(message.parent.created_by_id)
            ids.update(message.parent.replies.filter(is_deleted=False).values_list("created_by_id", flat=True))
        members = members.filter(user_id__in=ids - {None})
    # Someone who left the workspace still has a row here
    return people_in(channel.workspace, members.values_list("user_id", flat=True))


@shared_task
def push_message(message_id):
    message = (
        Message.objects.filter(pk=message_id, is_deleted=False)
        .select_related("channel__workspace", "created_by", "parent")
        .first()
    )
    if message is None:
        return
    channel = message.channel
    author = message.created_by.display_name if message.created_by else "Someone"
    thread = f"?thread={message.parent_id}" if message.parent_id else ""
    notification = {
        "title": author if channel.direct_key else f"{author} in #{channel.name}",
        "body": plain_text(message.html),
        "url": f"/{channel.workspace.slug}/chat/{channel.id}/{thread}",
        "tag": str(channel.id),
    }
    for device in PushDevice.objects.filter(created_by_id__in=people_to_tell(message)):
        try:
            if not send(device.endpoint, device.p256dh, device.auth, json.dumps(notification).encode()):
                device.delete()
        except Exception as e:
            # One phone that can't be reached must not stop the others
            log_exception(e)
