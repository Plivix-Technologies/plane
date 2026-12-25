# SPDX-License-Identifier: AGPL-3.0-only

from rest_framework import serializers

from plane.db.models import WorkspaceMember

from .models import Folder, Team


class FolderSerializer(serializers.ModelSerializer):
    project_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Folder
        fields = ["id", "name", "sort_order", "project_id"]


class TeamSerializer(serializers.ModelSerializer):
    color = serializers.RegexField(r"^#[0-9a-fA-F]{6}$", required=False)
    member_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False)

    class Meta:
        model = Team
        fields = ["id", "name", "color", "member_ids"]

    def validate_name(self, value):
        teams = Team.objects.filter(workspace=self.context["workspace"], name__iexact=value)
        if self.instance:
            teams = teams.exclude(pk=self.instance.pk)
        if teams.exists():
            raise serializers.ValidationError("A team with this name already exists.")
        return value

    def validate_member_ids(self, value):
        wanted = set(value)
        found = WorkspaceMember.objects.filter(
            workspace=self.context["workspace"], member_id__in=wanted, is_active=True
        ).values_list("member_id", flat=True)
        if set(found) != wanted:
            raise serializers.ValidationError("Every member must be in this workspace.")
        return value

    def create(self, validated_data):
        member_ids = validated_data.pop("member_ids", [])
        team = super().create(validated_data)
        team.members.set(member_ids)
        return team

    def update(self, instance, validated_data):
        member_ids = validated_data.pop("member_ids", None)
        team = super().update(instance, validated_data)
        if member_ids is not None:
            team.members.set(member_ids)
        return team

    def to_representation(self, instance):
        active = set(self.context["active_member_ids"])
        return {
            **super().to_representation(instance),
            "member_ids": [str(user.id) for user in instance.members.all() if user.id in active],
        }
