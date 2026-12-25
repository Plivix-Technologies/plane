# SPDX-License-Identifier: AGPL-3.0-only

import math

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from django.utils.dateparse import parse_date
from rest_framework import serializers

from plane.db.models import ProjectMember

from .models import Checklist, ChecklistItem, Field, Repeat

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
