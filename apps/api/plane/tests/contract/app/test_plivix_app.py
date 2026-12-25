# SPDX-License-Identifier: AGPL-3.0-only

"""Contract tests for folders and teams, which Plivix adds to Plane."""

from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from plane.db.models import Module, Project, ProjectMember, User, Workspace, WorkspaceMember
from plane.plivix.models import Folder, FolderList, Team


def _user(workspace, workspace_role=15, project=None, project_role=15):
    unique_id = uuid4().hex[:8]
    user = User.objects.create(email=f"user-{unique_id}@plane.so", username=f"user_{unique_id}")
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=workspace_role)
    if project:
        ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=project_role)
    client = APIClient()
    client.force_authenticate(user=user)
    return user, client


@pytest.fixture
def space(db, workspace):
    return Project.objects.create(name="Website", identifier="WEB", workspace=workspace)


@pytest.fixture
def other_space(db, workspace):
    return Project.objects.create(name="Secret", identifier="SEC", workspace=workspace)


def _folders(workspace, project):
    return f"/api/workspaces/{workspace.slug}/projects/{project.id}/folders/"


def _list_folder(workspace, project, module):
    return f"/api/workspaces/{workspace.slug}/projects/{project.id}/modules/{module.id}/folder/"


@pytest.mark.contract
@pytest.mark.django_db
class TestFolders:
    def test_member_groups_lists_and_the_sidebar_shows_it(self, workspace, space):
        _, client = _user(workspace, project=space)
        module = Module.objects.create(name="Blog", project=space)
        folder = client.post(_folders(workspace, space), {"name": "Content"}, format="json")
        assert folder.status_code == 201, folder.data

        response = client.put(_list_folder(workspace, space, module), {"folder_id": folder.data["id"]}, format="json")
        assert response.status_code == 200

        data = client.get(f"/api/workspaces/{workspace.slug}/hierarchy/").data
        assert [f["name"] for f in data["folders"]] == ["Content"]
        assert str(data["lists"][0]["folder_id"]) == folder.data["id"]
        assert data["lists"][0]["total_issues"] == 0

    def test_deleting_a_folder_keeps_its_lists(self, workspace, space):
        _, client = _user(workspace, project=space)
        module = Module.objects.create(name="Blog", project=space)
        folder = Folder.objects.create(name="Content", project=space)
        FolderList.objects.create(module=module, folder=folder)

        assert client.delete(f"{_folders(workspace, space)}{folder.id}/").status_code == 204
        assert Module.objects.filter(pk=module.id).exists()
        assert client.get(f"/api/workspaces/{workspace.slug}/hierarchy/").data["lists"][0]["folder_id"] is None

    def test_a_space_the_person_is_not_in_stays_hidden_and_locked(self, workspace, space, other_space):
        _, client = _user(workspace, project=space)
        folder = Folder.objects.create(name="Hidden", project=other_space)
        module = Module.objects.create(name="Hidden list", project=other_space)

        data = client.get(f"/api/workspaces/{workspace.slug}/hierarchy/").data
        assert data == {"folders": [], "lists": []}
        assert client.post(_folders(workspace, other_space), {"name": "x"}, format="json").status_code == 403
        assert (
            client.patch(f"{_folders(workspace, space)}{folder.id}/", {"name": "x"}, format="json").status_code == 404
        )
        assert client.put(_list_folder(workspace, other_space, module), {}, format="json").status_code == 403

    def test_a_list_cannot_go_into_another_space_s_folder(self, workspace, space, other_space):
        _, client = _user(workspace, project=space)
        module = Module.objects.create(name="Blog", project=space)
        folder = Folder.objects.create(name="Hidden", project=other_space)
        response = client.put(_list_folder(workspace, space, module), {"folder_id": str(folder.id)}, format="json")
        assert response.status_code == 404

    def test_guest_cannot_change_folders(self, workspace, space):
        _, client = _user(workspace, workspace_role=5, project=space, project_role=5)
        assert client.post(_folders(workspace, space), {"name": "x"}, format="json").status_code == 403


@pytest.mark.contract
@pytest.mark.django_db
class TestTeams:
    def url(self, workspace):
        return f"/api/workspaces/{workspace.slug}/teams/"

    def test_member_makes_and_changes_a_team(self, workspace):
        user, client = _user(workspace)
        response = client.post(self.url(workspace), {"name": "Design", "member_ids": [str(user.id)]}, format="json")
        assert response.status_code == 201, response.data
        assert response.data["member_ids"] == [str(user.id)]

        team_url = f"{self.url(workspace)}{response.data['id']}/"
        assert client.patch(team_url, {"member_ids": []}, format="json").data["member_ids"] == []
        assert client.post(self.url(workspace), {"name": "design"}, format="json").status_code == 400
        # only an admin deletes a team
        assert client.delete(team_url).status_code == 403

    def test_only_people_of_this_workspace_can_be_added(self, workspace):
        _, client = _user(workspace)
        stranger = User.objects.create(email="stranger@plane.so", username="stranger")
        response = client.post(self.url(workspace), {"name": "X", "member_ids": [str(stranger.id)]}, format="json")
        assert response.status_code == 400
        assert not Team.objects.exists()

    def test_other_workspaces_and_guests_have_no_access(self, workspace):
        _, outsider = _user(Workspace.objects.create(name="Other", slug="other", owner=workspace.owner))
        assert outsider.get(self.url(workspace)).status_code == 403
        _, guest = _user(workspace, workspace_role=5)
        assert guest.get(self.url(workspace)).status_code == 403
