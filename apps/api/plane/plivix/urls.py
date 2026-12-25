# SPDX-License-Identifier: AGPL-3.0-only

from django.urls import path

from .views import FolderEndpoint, HierarchyEndpoint, ListFolderEndpoint, PushDeviceEndpoint, TeamEndpoint

PROJECT = "workspaces/<str:slug>/projects/<uuid:project_id>"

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
]
