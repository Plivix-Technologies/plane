# SPDX-License-Identifier: AGPL-3.0-only

"""Goals of a workspace, with targets that show how far they are."""

from django.db import transaction
from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission
from plane.app.views.base import BaseAPIView
from plane.db.models import Module, ModuleIssue, Workspace, WorkspaceMember

from .models import Goal, Target

MEMBERS = [ROLE.ADMIN, ROLE.MEMBER]


def lists_of(user, workspace):
    """The lists in the spaces that the person is in."""
    return Module.objects.filter(
        workspace=workspace,
        archived_at__isnull=True,
        project__archived_at__isnull=True,
        project__project_projectmember__member=user,
        project__project_projectmember__is_active=True,
    )


def count_tasks(targets):
    """For each target of the type "tasks": how many tasks are done, and how many there are."""
    counts = (
        ModuleIssue.objects.filter(
            module__in=Target.lists.through.objects.filter(target__in=targets).values("module_id"),
            issue__deleted_at__isnull=True,
            issue__archived_at__isnull=True,
            issue__is_draft=False,
        )
        # What is cancelled does not have to be done anymore
        .exclude(issue__state__group="cancelled")
        .order_by()
        .values_list("module_id")
        .annotate(
            done=Count("issue_id", distinct=True, filter=Q(issue__state__group="completed")),
            total=Count("issue_id", distinct=True),
        )
    )
    return {module_id: (done, total) for module_id, done, total in counts}


class TargetSerializer(serializers.ModelSerializer):
    list_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False, max_length=50)

    class Meta:
        model = Target
        fields = ["id", "name", "type", "unit", "start", "end", "current", "sort_order", "list_ids"]
        read_only_fields = ["id"]
        extra_kwargs = {name: {"coerce_to_string": False} for name in ("start", "end", "current")}

    def validate(self, data):
        def value(name):
            return data.get(name, getattr(self.instance, name, None))

        if self.instance and value("type") != self.instance.type:
            raise serializers.ValidationError({"type": "The type can't be changed. Make a new target."})
        start, end = data.get("start", self.instance.start if self.instance else 0), value("end")
        if value("type") in ("number", "money") and (end is None or start == end):
            raise serializers.ValidationError({"end": "The target has to differ from the start."})
        if value("type") == "done":
            data.update({"start": 0, "end": 1, "current": 1 if data.get("current", value("current")) else 0})
        if "list_ids" in data or (value("type") == "tasks" and not self.instance):
            ids = set(data.pop("list_ids", []))
            if value("type") != "tasks" or not ids:
                raise serializers.ValidationError({"list_ids": "Choose at least one list."})
            data["lists"] = list(self.context["lists"].filter(pk__in=ids).distinct())
            # Someone who is not in all spaces keeps the lists that they can't see
            hidden = self.instance.lists.exclude(pk__in=self.context["lists"].values("pk")) if self.instance else []
            if len(data["lists"]) + len({target_list.pk for target_list in hidden} & ids) != len(ids):
                raise serializers.ValidationError({"list_ids": "Choose lists of your spaces."})
            data["lists"] += hidden
        return data


class GoalSerializer(serializers.ModelSerializer):
    color = serializers.RegexField(r"^#[0-9a-fA-F]{6}$", required=False)
    owner_ids = serializers.PrimaryKeyRelatedField(source="owners", many=True, read_only=True)

    class Meta:
        model = Goal
        fields = [
            "id",
            "name",
            "description",
            "color",
            "due_date",
            "is_private",
            "is_archived",
            "owner_ids",
            "created_by",
            "created_at",
        ]
        read_only_fields = ["id", "created_by", "created_at"]
        extra_kwargs = {"description": {"max_length": 5000}, "due_date": {"required": False, "allow_null": True}}


def part_of(target, counts):
    """From 0 to 1: how much of the way is behind us. The way can also go down, such as from 9 complaints to 0."""
    if target.type == Target.Type.TASKS:
        rows = [counts.get(target_list.pk, (0, 0)) for target_list in target.lists.all()]
        done, total = sum(row[0] for row in rows), sum(row[1] for row in rows)
        return (done / total if total else 0), done, total
    part = float((target.current - target.start) / (target.end - target.start)) if target.end != target.start else 0
    return min(max(part, 0), 1), target.current, target.end


def goal_rows(goals):
    goals = list(goals.prefetch_related("owners", "targets__lists"))
    counts = count_tasks([target.pk for goal in goals for target in goal.targets.all() if target.type == "tasks"])
    rows = []
    for goal in goals:
        targets = []
        for target in goal.targets.all():
            part, current, end = part_of(target, counts)
            targets.append(
                {
                    **TargetSerializer(target).data,
                    "current": float(current),
                    "end": float(end),
                    "list_ids": [target_list.pk for target_list in target.lists.all()],
                    "progress": part,
                }
            )
        progress = sum(target["progress"] for target in targets) / len(targets) if targets else 0
        rows.append({**GoalSerializer(goal).data, "targets": targets, "progress": progress})
    return rows


class GoalView(BaseAPIView):
    def goals(self, slug):
        user = self.request.user
        mine = Q(created_by=user) | Q(pk__in=user.plivix_goals.values("pk"))
        return Goal.objects.filter(Q(is_private=False) | mine, workspace__slug=slug)

    def editable(self, slug, pk):
        """Its owners, who made it, and workspace admins change a goal. Others can see it."""
        goal = get_object_or_404(self.goals(slug), pk=pk)
        user = self.request.user
        if (
            goal.created_by_id != user.id
            and not goal.owners.filter(pk=user.pk).exists()
            and not WorkspaceMember.objects.filter(
                workspace__slug=slug, member=user, is_active=True, role=ROLE.ADMIN.value
            ).exists()
        ):
            raise PermissionDenied("Only the owners of the goal can change it.")
        return goal

    def answer(self, goal, code=status.HTTP_200_OK):
        return Response(goal_rows(Goal.objects.filter(pk=goal.pk))[0], status=code)

    def set_owners(self, goal, slug):
        if "owner_ids" not in self.request.data:
            return
        ids = serializers.ListField(child=serializers.UUIDField()).run_validation(self.request.data["owner_ids"])
        people = WorkspaceMember.objects.filter(
            workspace__slug=slug, member_id__in=ids, is_active=True, role__gt=ROLE.GUEST.value
        ).values_list("member_id", flat=True)
        if set(people) != set(ids):
            raise serializers.ValidationError({"owner_ids": "Choose members of this workspace."})
        goal.owners.set(people)


class GoalEndpoint(GoalView):
    @allow_permission(MEMBERS, level="WORKSPACE")
    def get(self, request, slug):
        return Response(goal_rows(self.goals(slug)))

    @allow_permission(MEMBERS, level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        serializer = GoalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            goal = serializer.save(workspace=workspace, created_by=request.user)
            goal.owners.set([request.user])
            self.set_owners(goal, slug)
        return self.answer(goal, status.HTTP_201_CREATED)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def patch(self, request, slug, pk):
        serializer = GoalSerializer(self.editable(slug, pk), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            goal = serializer.save()
            self.set_owners(goal, slug)
        return self.answer(goal)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def delete(self, request, slug, pk):
        self.editable(slug, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TargetEndpoint(GoalView):
    def serializer(self, goal, target=None):
        context = {"lists": lists_of(self.request.user, goal.workspace)}
        serializer = TargetSerializer(target, data=self.request.data, partial=target is not None, context=context)
        serializer.is_valid(raise_exception=True)
        return serializer

    @allow_permission(MEMBERS, level="WORKSPACE")
    def post(self, request, slug, goal_id):
        goal = self.editable(slug, goal_id)
        last = goal.targets.aggregate(last=Max("sort_order"))["last"] or 0
        with transaction.atomic():
            self.serializer(goal).save(goal=goal, created_by=request.user, sort_order=last + 10000)
        return self.answer(goal, status.HTTP_201_CREATED)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def patch(self, request, slug, goal_id, pk):
        goal = self.editable(slug, goal_id)
        with transaction.atomic():
            self.serializer(goal, get_object_or_404(goal.targets, pk=pk)).save()
        return self.answer(goal)

    @allow_permission(MEMBERS, level="WORKSPACE")
    def delete(self, request, slug, goal_id, pk):
        goal = self.editable(slug, goal_id)
        get_object_or_404(goal.targets, pk=pk).delete()
        return self.answer(goal)
