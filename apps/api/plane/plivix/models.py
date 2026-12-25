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


class Checklist(PlivixModel):
    issue = models.ForeignKey("db.Issue", on_delete=models.CASCADE, related_name="plivix_checklists")
    name = models.CharField(max_length=255, default="Checklist")
    sort_order = models.FloatField(default=65535)

    class Meta:
        db_table = "plivix_checklists"
        ordering = ("sort_order", "created_at")


class ChecklistItem(PlivixModel):
    checklist = models.ForeignKey(Checklist, on_delete=models.CASCADE, related_name="items")
    name = models.CharField(max_length=500)
    is_done = models.BooleanField(default=False)
    assignee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    sort_order = models.FloatField(default=65535)

    class Meta:
        db_table = "plivix_checklist_items"
        ordering = ("sort_order", "created_at")


class Repeat(PlivixModel):
    """A task that comes back when it is done, with its dates moved on."""

    class Unit(models.TextChoices):
        DAY = "day"
        WEEKDAY = "weekday"
        WEEK = "week"
        MONTH = "month"
        YEAR = "year"

    issue = models.OneToOneField("db.Issue", on_delete=models.CASCADE, related_name="plivix_repeat")
    unit = models.CharField(max_length=10, choices=Unit.choices)
    every = models.PositiveSmallIntegerField(default=1)
    # False opens the same task again, True keeps it done and makes the next one
    new_task = models.BooleanField(default=False)

    class Meta:
        db_table = "plivix_repeats"


class Field(PlivixModel):
    """A field that a space adds to its tasks."""

    class Type(models.TextChoices):
        TEXT = "text"
        NUMBER = "number"
        DATE = "date"
        DROPDOWN = "dropdown"
        CHECKBOX = "checkbox"
        URL = "url"

    project = models.ForeignKey("db.Project", on_delete=models.CASCADE, related_name="plivix_fields")
    name = models.CharField(max_length=255)
    type = models.CharField(max_length=10, choices=Type.choices)
    # The choices of a dropdown: [{"id", "name", "color"}]
    options = models.JSONField(default=list, blank=True)
    sort_order = models.FloatField(default=65535)

    class Meta:
        db_table = "plivix_fields"
        ordering = ("sort_order", "created_at")


class FieldValue(models.Model):
    field = models.ForeignKey(Field, on_delete=models.CASCADE, related_name="values")
    issue = models.ForeignKey("db.Issue", on_delete=models.CASCADE, related_name="plivix_field_values")
    value = models.JSONField()

    class Meta:
        db_table = "plivix_field_values"
        constraints = [models.UniqueConstraint(fields=["field", "issue"], name="plivix_field_value_unique")]


class Automation(PlivixModel):
    """When something happens to a task of a space, and the task fits, change the task."""

    class Trigger(models.TextChoices):
        CREATED = "created"
        STATUS = "status"
        PRIORITY = "priority"
        ASSIGNEE_ADDED = "assignee_added"
        ASSIGNEE_REMOVED = "assignee_removed"
        TAG_ADDED = "tag_added"
        TAG_REMOVED = "tag_removed"
        LIST_ADDED = "list_added"
        START_DATE = "start_date"
        DUE_DATE = "due_date"
        DUE_DATE_ARRIVES = "due_date_arrives"
        COMMENT = "comment"

    project = models.ForeignKey("db.Project", on_delete=models.CASCADE, related_name="plivix_automations")
    name = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True)
    trigger = models.CharField(max_length=20, choices=Trigger.choices)
    # What it changed from and to. An empty list is anything.
    trigger_from = models.JSONField(default=list, blank=True)
    trigger_to = models.JSONField(default=list, blank=True)
    # [{"type", "values", "is_not"}], and all of them have to fit
    conditions = models.JSONField(default=list, blank=True)
    # [{"type", "value"}], done in this order
    actions = models.JSONField(default=list)
    run_count = models.PositiveIntegerField(default=0)
    last_run_at = models.DateTimeField(null=True)

    class Meta:
        db_table = "plivix_automations"
        ordering = ("created_at",)
