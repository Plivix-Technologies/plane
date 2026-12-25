# SPDX-License-Identifier: AGPL-3.0-only

import math

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from django.utils.dateparse import parse_date
from rest_framework import serializers

from plane.db.models import Label, Module, ProjectMember, State

from .models import Automation, Checklist, ChecklistItem, Field, Repeat

MAX_TEXT = 2000


class ChecklistItemSerializer(serializers.ModelSerializer):
    assignee_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = ChecklistItem
        fields = ["id", "name", "is_done", "assignee_id", "sort_order"]

    def validate_assignee_id(self, value):
        if (
            value
            and not ProjectMember.objects.filter(
                project_id=self.context["project_id"], member_id=value, is_active=True
            ).exists()
        ):
            raise serializers.ValidationError("This person is not in the space.")
        return value


class ChecklistSerializer(serializers.ModelSerializer):
    items = ChecklistItemSerializer(many=True, read_only=True)

    class Meta:
        model = Checklist
        fields = ["id", "name", "sort_order", "items"]


class RepeatSerializer(serializers.ModelSerializer):
    every = serializers.IntegerField(min_value=1, max_value=99, default=1)

    class Meta:
        model = Repeat
        fields = ["unit", "every", "new_task"]


class OptionSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=40)
    name = serializers.CharField(max_length=100)
    color = serializers.RegexField(r"^#[0-9a-fA-F]{6}$")


class FieldSerializer(serializers.ModelSerializer):
    options = OptionSerializer(many=True, required=False)

    class Meta:
        model = Field
        fields = ["id", "name", "type", "options", "sort_order"]

    def validate_type(self, value):
        if self.instance and self.instance.type != value:
            raise serializers.ValidationError("The type of a field can't change, because tasks already use it.")
        return value

    def validate_options(self, value):
        if len(value) > 100:
            raise serializers.ValidationError("A dropdown has at most 100 options.")
        if len({option["id"] for option in value}) != len(value):
            raise serializers.ValidationError("Every option needs its own id.")
        return [dict(option) for option in value]

    def validate(self, attrs):
        kind = self.instance.type if self.instance else attrs["type"]
        options = attrs.get("options", self.instance.options if self.instance else [])
        if kind == Field.Type.DROPDOWN and not options:
            raise serializers.ValidationError({"options": "A dropdown needs at least one option."})
        if kind != Field.Type.DROPDOWN:
            attrs["options"] = []
        return attrs


def clean_value(field, value):
    """The value of a task in a field, or None when it is emptied."""
    if value is None or value == "" or value is False:
        return None
    kind = field.type
    if kind == Field.Type.CHECKBOX and value is True:
        return True
    if kind == Field.Type.NUMBER and isinstance(value, (int, float)) and not isinstance(value, bool):
        if math.isfinite(value) and abs(value) < 1e15:
            return value
    if isinstance(value, str) and len(value) <= MAX_TEXT:
        if kind == Field.Type.TEXT:
            return value
        if kind == Field.Type.DROPDOWN and any(option["id"] == value for option in field.options):
            return value
        try:
            if kind == Field.Type.DATE and parse_date(value):
                return value
            if kind == Field.Type.URL:
                URLValidator(schemes=["http", "https"])(value)
                return value
        except (ValueError, DjangoValidationError):
            pass
    raise serializers.ValidationError({"value": f"This is not a valid value for {field.name}."})


PRIORITIES = {"urgent", "high", "medium", "low", "none"}
# What an automation can look at or change, and the kind of thing that it names
TRIGGER_KINDS = {
    "status": "status",
    "priority": "priority",
    "assignee_added": "person",
    "assignee_removed": "person",
    "tag_added": "tag",
    "tag_removed": "tag",
    "list_added": "list",
}
CONDITION_KINDS = {"status": "status", "priority": "priority", "assignee": "person", "tag": "tag", "list": "list"}
ACTION_KINDS = {
    "status": "status",
    "priority": "priority",
    "add_to_list": "list",
    "add_assignees": "person",
    "remove_assignees": "person",
    "add_tags": "tag",
    "remove_tags": "tag",
}
ONE_VALUE = {"status", "priority", "add_to_list"}


class IdsField(serializers.ListField):
    child = serializers.CharField(max_length=40)
    max_length = 100


class ConditionSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=list(CONDITION_KINDS))
    values = IdsField(allow_empty=False)
    is_not = serializers.BooleanField(default=False)


class ActionSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=[*ACTION_KINDS, "start_date", "due_date", "comment"])
    value = serializers.JSONField(allow_null=True)

    def validate(self, attrs):
        kind, value = attrs["type"], attrs["value"]
        if kind in ONE_VALUE:
            fits = isinstance(value, str)
        elif kind in ACTION_KINDS:
            fits = isinstance(value, list) and 0 < len(value) <= 100 and all(isinstance(id, str) for id in value)
        elif kind == "comment":
            fits = isinstance(value, str) and 0 < len(value.strip()) <= MAX_TEXT
        else:
            # Days after the day it runs. None empties the date.
            fits = value is None or (type(value) is int and 0 <= value <= 3650)
        if not fits:
            raise serializers.ValidationError({"value": "This action is not complete."})
        return attrs


class AutomationSerializer(serializers.ModelSerializer):
    trigger_from = IdsField(required=False)
    trigger_to = IdsField(required=False)
    conditions = ConditionSerializer(many=True, required=False)
    actions = ActionSerializer(many=True, allow_empty=False)

    class Meta:
        model = Automation
        fields = [
            "id",
            "name",
            "is_active",
            "trigger",
            "trigger_from",
            "trigger_to",
            "conditions",
            "actions",
            "run_count",
            "last_run_at",
            "created_by",
        ]
        read_only_fields = ["run_count", "last_run_at", "created_by"]

    def _check(self, kind, values):
        """Everything that is named has to be in this space."""
        project_id = self.context["project_id"]
        if kind == "priority":
            known = PRIORITIES
        else:
            rows, column = {
                "status": (State.objects.filter(project_id=project_id), "id"),
                "tag": (Label.objects.filter(project_id=project_id), "id"),
                "list": (Module.objects.filter(project_id=project_id), "id"),
                "person": (ProjectMember.objects.filter(project_id=project_id, is_active=True), "member_id"),
            }[kind]
            known = {str(id) for id in rows.values_list(column, flat=True)}
        if not set(values) <= known:
            raise serializers.ValidationError(f"This {kind} is not in the space.")

    def validate(self, attrs):
        trigger = attrs.get("trigger", self.instance and self.instance.trigger)
        for key in ("trigger_from", "trigger_to"):
            if trigger not in TRIGGER_KINDS or (key == "trigger_from" and trigger not in ("status", "priority")):
                attrs[key] = []
            else:
                self._check(TRIGGER_KINDS[trigger], attrs.get(key, []))
        for condition in attrs.get("conditions", []):
            self._check(CONDITION_KINDS[condition["type"]], condition["values"])
        for action in attrs.get("actions", []):
            if action["type"] in ACTION_KINDS:
                value = action["value"]
                self._check(ACTION_KINDS[action["type"]], [value] if isinstance(value, str) else value)
        for key in ("conditions", "actions"):
            if key in attrs:
                attrs[key] = [dict(row) for row in attrs[key]]
        return attrs
