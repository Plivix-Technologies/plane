# SPDX-License-Identifier: AGPL-3.0-only

from collections import defaultdict

from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission, issue_hidden_from_guest
from plane.app.permissions.base import visible_issue_q
from plane.app.views.base import BaseAPIView
from plane.db.models import Issue, Project

from .models import Automation, Checklist, ChecklistItem, Field, FieldValue, Repeat
from .task_serializers import (
    AutomationSerializer,
    ChecklistItemSerializer,
    ChecklistSerializer,
    FieldSerializer,
    RepeatSerializer,
    clean_value,
)

EVERYONE = [ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST]
EDITORS = [ROLE.ADMIN, ROLE.MEMBER]


def next_sort_order(rows):
    return (rows.aggregate(last=Max("sort_order"))["last"] or 0) + 10000


def get_task(slug, project_id, issue_id):
    return get_object_or_404(Issue, pk=issue_id, project_id=project_id, workspace__slug=slug)


class SpaceExtrasEndpoint(BaseAPIView):
    """What Plivix adds to the tasks of a space, for its list and board, in one request."""

    @allow_permission(EVERYONE)
    def get(self, request, slug, project_id):
        project = get_object_or_404(Project, pk=project_id, workspace__slug=slug)
        tasks = Issue.objects.filter(visible_issue_q(request.user), project=project).values("id")
        values = defaultdict(dict)
        for issue_id, field_id, value in FieldValue.objects.filter(field__project=project, issue__in=tasks).values_list(
            "issue_id", "field_id", "value"
        ):
            values[str(issue_id)][str(field_id)] = value
        checklists = (
            ChecklistItem.objects.filter(checklist__issue__in=tasks)
            .order_by()
            .values_list("checklist__issue_id")
            .annotate(done=Count("id", filter=Q(is_done=True)), total=Count("id"))
        )
        return Response(
            {
                "fields": FieldSerializer(project.plivix_fields.all(), many=True).data,
                "values": values,
                "checklists": {str(issue_id): [done, total] for issue_id, done, total in checklists},
                "is_automated": project.plivix_automations.filter(is_active=True).exists(),
                "repeating": list(Repeat.objects.filter(issue__in=tasks).values_list("issue_id", flat=True)),
            }
        )


class TaskExtrasEndpoint(BaseAPIView):
    @allow_permission(EVERYONE)
    def get(self, request, slug, project_id, issue_id):
        task = get_task(slug, project_id, issue_id)
        if issue_hidden_from_guest(request, slug, project_id, issue_id):
            raise PermissionDenied("You are not allowed to view this task")
        repeat = Repeat.objects.filter(issue=task).first()
        return Response(
            {
                "checklists": ChecklistSerializer(
                    task.plivix_checklists.prefetch_related("items"), many=True, context={"project_id": project_id}
                ).data,
                "repeat": RepeatSerializer(repeat).data if repeat else None,
                "values": {
                    str(field_id): value
                    for field_id, value in task.plivix_field_values.values_list("field_id", "value")
                },
            }
        )


class ChecklistEndpoint(BaseAPIView):
    def get_checklist(self, slug, project_id, issue_id, pk):
        return get_object_or_404(Checklist, pk=pk, issue=get_task(slug, project_id, issue_id))

    @allow_permission(EDITORS)
    def post(self, request, slug, project_id, issue_id):
        task = get_task(slug, project_id, issue_id)
        serializer = ChecklistSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(issue=task, created_by=request.user, sort_order=next_sort_order(task.plivix_checklists))
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission(EDITORS)
    def patch(self, request, slug, project_id, issue_id, pk):
        checklist = self.get_checklist(slug, project_id, issue_id, pk)
        serializer = ChecklistSerializer(checklist, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @allow_permission(EDITORS)
    def delete(self, request, slug, project_id, issue_id, pk):
        self.get_checklist(slug, project_id, issue_id, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChecklistItemEndpoint(BaseAPIView):
    def get_checklist(self, slug, project_id, issue_id, checklist_id):
        return get_object_or_404(Checklist, pk=checklist_id, issue=get_task(slug, project_id, issue_id))

    @allow_permission(EDITORS)
    def post(self, request, slug, project_id, issue_id, checklist_id):
        checklist = self.get_checklist(slug, project_id, issue_id, checklist_id)
        serializer = ChecklistItemSerializer(data=request.data, context={"project_id": project_id})
        serializer.is_valid(raise_exception=True)
        serializer.save(checklist=checklist, created_by=request.user, sort_order=next_sort_order(checklist.items))
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission(EDITORS)
    def patch(self, request, slug, project_id, issue_id, checklist_id, pk):
        item = get_object_or_404(self.get_checklist(slug, project_id, issue_id, checklist_id).items, pk=pk)
        serializer = ChecklistItemSerializer(item, data=request.data, partial=True, context={"project_id": project_id})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @allow_permission(EDITORS)
    def delete(self, request, slug, project_id, issue_id, checklist_id, pk):
        get_object_or_404(self.get_checklist(slug, project_id, issue_id, checklist_id).items, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RepeatEndpoint(BaseAPIView):
    @allow_permission(EDITORS)
    def put(self, request, slug, project_id, issue_id):
        task = get_task(slug, project_id, issue_id)
        serializer = RepeatSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        repeat, _ = Repeat.objects.update_or_create(
            issue=task,
            defaults=serializer.validated_data,
            create_defaults={**serializer.validated_data, "created_by": request.user},
        )
        return Response(RepeatSerializer(repeat).data)

    @allow_permission(EDITORS)
    def delete(self, request, slug, project_id, issue_id):
        Repeat.objects.filter(issue=get_task(slug, project_id, issue_id)).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FieldEndpoint(BaseAPIView):
    def get_field(self, slug, project_id, pk):
        return get_object_or_404(Field, pk=pk, project_id=project_id, project__workspace__slug=slug)

    @allow_permission(EDITORS)
    def post(self, request, slug, project_id):
        project = get_object_or_404(Project, pk=project_id, workspace__slug=slug)
        serializer = FieldSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(project=project, created_by=request.user, sort_order=next_sort_order(project.plivix_fields))
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission(EDITORS)
    def patch(self, request, slug, project_id, pk):
        serializer = FieldSerializer(self.get_field(slug, project_id, pk), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        field = serializer.save()
        if field.type == Field.Type.DROPDOWN:
            field.values.exclude(value__in=[option["id"] for option in field.options]).delete()
        return Response(serializer.data)

    @allow_permission([ROLE.ADMIN])
    def delete(self, request, slug, project_id, pk):
        """Removes the field and what the tasks have in it."""
        self.get_field(slug, project_id, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FieldValueEndpoint(BaseAPIView):
    @allow_permission(EDITORS)
    def put(self, request, slug, project_id, issue_id, pk):
        task = get_task(slug, project_id, issue_id)
        field = get_object_or_404(Field, pk=pk, project_id=project_id)
        value = clean_value(field, request.data.get("value"))
        if value is None:
            FieldValue.objects.filter(field=field, issue=task).delete()
        else:
            FieldValue.objects.update_or_create(field=field, issue=task, defaults={"value": value})
        return Response({"value": value})


class AutomationEndpoint(BaseAPIView):
    def get_automation(self, slug, project_id, pk):
        return get_object_or_404(Automation, pk=pk, project_id=project_id, project__workspace__slug=slug)

    @allow_permission(EDITORS)
    def get(self, request, slug, project_id):
        automations = Automation.objects.filter(project_id=project_id, project__workspace__slug=slug)
        return Response(AutomationSerializer(automations, many=True).data)

    @allow_permission([ROLE.ADMIN])
    def post(self, request, slug, project_id):
        project = get_object_or_404(Project, pk=project_id, workspace__slug=slug)
        serializer = AutomationSerializer(data=request.data, context={"project_id": project_id})
        serializer.is_valid(raise_exception=True)
        if project.plivix_automations.count() >= 100:
            raise ValidationError("A space has at most 100 automations.")
        serializer.save(project=project, created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN])
    def patch(self, request, slug, project_id, pk):
        serializer = AutomationSerializer(
            self.get_automation(slug, project_id, pk),
            data=request.data,
            partial=True,
            context={"project_id": project_id},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @allow_permission([ROLE.ADMIN])
    def delete(self, request, slug, project_id, pk):
        self.get_automation(slug, project_id, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
