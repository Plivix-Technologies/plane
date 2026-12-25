# SPDX-License-Identifier: AGPL-3.0-only

from django.urls import path

from .task_views import (
    AutomationEndpoint,
    ChecklistEndpoint,
    ChecklistItemEndpoint,
    FieldEndpoint,
    FieldValueEndpoint,
    RepeatEndpoint,
    SpaceExtrasEndpoint,
    TaskExtrasEndpoint,
)
from .views import FolderEndpoint, HierarchyEndpoint, ListFolderEndpoint, PushDeviceEndpoint, TeamEndpoint

PROJECT = "workspaces/<str:slug>/projects/<uuid:project_id>"
TASK = f"{PROJECT}/issues/<uuid:issue_id>"
CHECKLIST = f"{TASK}/checklists/<uuid:checklist_id>/items"

urlpatterns = [
    path("users/me/push-devices/", PushDeviceEndpoint.as_view(), name="plivix-push-devices"),
    path("workspaces/<str:slug>/hierarchy/", HierarchyEndpoint.as_view(), name="plivix-hierarchy"),
    path(f"{PROJECT}/folders/", FolderEndpoint.as_view(http_method_names=["post"]), name="plivix-folders"),
    path(
        f"{PROJECT}/folders/<uuid:pk>/",
        FolderEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-folder",
    ),
    path(f"{PROJECT}/modules/<uuid:module_id>/folder/", ListFolderEndpoint.as_view(), name="plivix-list-folder"),
    path("workspaces/<str:slug>/teams/", TeamEndpoint.as_view(http_method_names=["get", "post"]), name="plivix-teams"),
    path(
        "workspaces/<str:slug>/teams/<uuid:pk>/",
        TeamEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-team",
    ),
    path(f"{PROJECT}/extras/", SpaceExtrasEndpoint.as_view(), name="plivix-space-extras"),
    path(f"{PROJECT}/fields/", FieldEndpoint.as_view(http_method_names=["post"]), name="plivix-fields"),
    path(
        f"{PROJECT}/fields/<uuid:pk>/",
        FieldEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-field",
    ),
    path(
        f"{PROJECT}/automations/",
        AutomationEndpoint.as_view(http_method_names=["get", "post"]),
        name="plivix-automations",
    ),
    path(
        f"{PROJECT}/automations/<uuid:pk>/",
        AutomationEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-automation",
    ),
    path(f"{TASK}/extras/", TaskExtrasEndpoint.as_view(), name="plivix-task-extras"),
    path(f"{TASK}/repeat/", RepeatEndpoint.as_view(), name="plivix-repeat"),
    path(f"{TASK}/fields/<uuid:pk>/", FieldValueEndpoint.as_view(), name="plivix-field-value"),
    path(f"{TASK}/checklists/", ChecklistEndpoint.as_view(http_method_names=["post"]), name="plivix-checklists"),
    path(
        f"{TASK}/checklists/<uuid:pk>/",
        ChecklistEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-checklist",
    ),
    path(f"{CHECKLIST}/", ChecklistItemEndpoint.as_view(http_method_names=["post"]), name="plivix-checklist-items"),
    path(
        f"{CHECKLIST}/<uuid:pk>/",
        ChecklistItemEndpoint.as_view(http_method_names=["patch", "delete"]),
        name="plivix-checklist-item",
    ),
]
