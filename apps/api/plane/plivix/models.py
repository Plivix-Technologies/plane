# SPDX-License-Identifier: AGPL-3.0-only

import uuid

from django.conf import settings
from django.db import models


class PlivixModel(models.Model):
    id = models.UUIDField(default=uuid.uuid4, primary_key=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")

    class Meta:
        abstract = True


class Folder(PlivixModel):
    """Groups lists (Plane's modules) inside a space (Plane's project)."""

    project = models.ForeignKey("db.Project", on_delete=models.CASCADE, related_name="plivix_folders")
    name = models.CharField(max_length=255)
    sort_order = models.FloatField(default=65535)

    class Meta:
        db_table = "plivix_folders"
        ordering = ("sort_order", "created_at")


class FolderList(models.Model):
    """The folder a list is in. A list without a row sits directly in its space."""

    module = models.OneToOneField(
        "db.Module", on_delete=models.CASCADE, primary_key=True, related_name="plivix_folder_list"
    )
    folder = models.ForeignKey(Folder, on_delete=models.CASCADE, related_name="lists")

    class Meta:
        db_table = "plivix_folder_lists"


class Team(PlivixModel):
    """A named group of people in a workspace. It gives no access by itself."""

    workspace = models.ForeignKey("db.Workspace", on_delete=models.CASCADE, related_name="plivix_teams")
    name = models.CharField(max_length=255)
    color = models.CharField(max_length=7, default="#2c2163")
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="plivix_teams", db_table="plivix_team_members"
    )

    class Meta:
        db_table = "plivix_teams"
        ordering = ("name",)
        constraints = [models.UniqueConstraint(fields=["workspace", "name"], name="plivix_team_unique_name")]


class PushDevice(PlivixModel):
    """A phone or browser that shows the notifications of the person who made it (`created_by`)."""

    endpoint = models.CharField(max_length=1000, unique=True)
    p256dh = models.CharField(max_length=100)
    auth = models.CharField(max_length=50)

    class Meta:
        db_table = "plivix_push_devices"
