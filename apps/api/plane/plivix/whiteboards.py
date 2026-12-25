# SPDX-License-Identifier: AGPL-3.0-only

"""Whiteboards of a workspace.

People draw at the same time. The app sends only the elements that it changed, and asks for those that changed after the
revision that it has. When two people change the same element, the newer version stays, by the same rule as in the app.
"""

import time

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission
from plane.app.views.base import BaseAPIView
from plane.db.models import FileAsset, Workspace, WorkspaceMember

from .models import Whiteboard

MEMBERS = [ROLE.ADMIN, ROLE.MEMBER]
MAX_ELEMENTS = 10_000
# Left out where they aren't needed. They are big, and a new name must not put an old drawing back.
DRAWING = ("elements", "files", "revision")
# A deleted element stays this long, so that everyone who has the board open hears of it
KEEP_DELETED = 7 * 24 * 60 * 60 * 1000


class WhiteboardSerializer(serializers.ModelSerializer):
    class Meta:
        model = Whiteboard
        fields = ["id", "name", "is_private", "created_by", "created_at", "updated_at"]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]


class ElementSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=64)
    type = serializers.CharField(max_length=32)
    version = serializers.IntegerField(min_value=0)
    versionNonce = serializers.IntegerField(min_value=0)
    updated = serializers.IntegerField(min_value=0)


class SceneSerializer(serializers.Serializer):
    after = serializers.IntegerField(min_value=0)
    elements = serializers.ListField(child=serializers.DictField(), max_length=MAX_ELEMENTS)
    files = serializers.DictField(child=serializers.UUIDField(), required=False)

    def validate_elements(self, elements):
        ElementSerializer(data=elements, many=True).is_valid(raise_exception=True)
        return elements


def is_newer(element, other):
    return element["version"] > other["version"] or (
        element["version"] == other["version"] and element["versionNonce"] < other["versionNonce"]
    )


def changes(board, after):
    return Response(
        {
            "revision": board.revision,
            "elements": [row["element"] for row in board.elements.values() if row["revision"] > after],
            "files": board.files,
        }
    )


class WhiteboardView(BaseAPIView):
    def boards(self, slug):
        return Whiteboard.objects.filter(Q(is_private=False) | Q(created_by=self.request.user), workspace__slug=slug)


class WhiteboardEndpoint(WhiteboardView):
    @allow_permission(MEMBERS, level="WORKSPACE")
    def get(self, request, slug):
        return Response(WhiteboardSerializer(self.boards(slug).defer(*DRAWING), many=True).data)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        serializer = WhiteboardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(workspace=workspace, created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def patch(self, request, slug, pk):
        board = get_object_or_404(self.boards(slug).defer(*DRAWING), pk=pk)
        serializer = WhiteboardSerializer(board, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("is_private", board.is_private) != board.is_private:
            if board.created_by_id != request.user.id:
                raise PermissionDenied("Only who made the whiteboard can change who sees it.")
        serializer.save()
        return Response(serializer.data)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def delete(self, request, slug, pk):
        board = get_object_or_404(self.boards(slug).defer(*DRAWING), pk=pk)
        is_admin = WorkspaceMember.objects.filter(
            workspace__slug=slug, member=request.user, is_active=True, role=ROLE.ADMIN.value
        ).exists()
        if board.created_by_id != request.user.id and not is_admin:
            raise PermissionDenied("Only who made the whiteboard, or an admin, can delete it.")
        board.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SceneEndpoint(WhiteboardView):
    @allow_permission(MEMBERS, level="WORKSPACE")
    def get(self, request, slug, pk):
        after = serializers.IntegerField(min_value=0).run_validation(request.query_params.get("after", 0))
        boards = self.boards(slug)
        revision = get_object_or_404(boards.values_list("revision", flat=True), pk=pk)
        # Open boards ask every few seconds, mostly for nothing
        if after and revision == after:
            return Response({"revision": revision, "elements": [], "files": {}})
        return changes(get_object_or_404(boards, pk=pk), after)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def post(self, request, slug, pk):
        serializer = SceneSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            board = get_object_or_404(self.boards(slug).select_for_update(of=("self",)), pk=pk)
            revision = board.revision + 1
            now = time.time() * 1000
            elements = {
                key: row
                for key, row in board.elements.items()
                if not row["element"].get("isDeleted") or row["element"]["updated"] > now - KEEP_DELETED
            }
            is_changed = False
            for element in data["elements"]:
                known = elements.get(element["id"])
                if known is None or is_newer(element, known["element"]):
                    elements[element["id"]] = {"revision": revision, "element": element}
                    is_changed = True
            if len(elements) > MAX_ELEMENTS:
                raise serializers.ValidationError({"elements": "This whiteboard is full. Start a new one."})
            files = {key: str(asset) for key, asset in data.get("files", {}).items() if key not in board.files}
            if files:
                found = FileAsset.objects.filter(workspace_id=board.workspace_id, pk__in=files.values()).count()
                if found != len(set(files.values())):
                    raise serializers.ValidationError({"files": "Upload the picture to this workspace first."})
            if is_changed or files:
                board.elements, board.files, board.revision = elements, {**board.files, **files}, revision
                board.save(update_fields=["elements", "files", "revision", "updated_at"])
        return changes(board, data["after"])
