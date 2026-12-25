# SPDX-License-Identifier: AGPL-3.0-only

# ruff: noqa: F811  Fixtures of the other test file, asked for by name

"""Contract tests for goals, which Plivix adds to Plane."""

import pytest

from plane.db.models import Issue, Module, ModuleIssue, Project, State, Workspace
from plane.plivix.models import Goal, Target
from plane.tests.contract.app.test_plivix_app import _user
from plane.tests.contract.app.test_plivix_tasks_app import _member, space  # noqa: F401


def _goals(workspace, rest=""):
    return f"/api/workspaces/{workspace.slug}/goals/{rest}"


def _make(client, workspace, **rest):
    response = client.post(_goals(workspace), {"name": "Grow", **rest}, format="json")
    assert response.status_code == 201, response.data
    return response.data


def _target(client, workspace, goal, **data):
    return client.post(_goals(workspace, f"{goal['id']}/targets/"), {"name": "T", **data}, format="json")


@pytest.mark.contract
@pytest.mark.django_db
class TestGoals:
    def test_who_makes_a_goal_owns_it(self, workspace):
        user, client = _user(workspace)
        goal = _make(client, workspace, due_date="2027-01-31")
        assert goal["owner_ids"] == [user.id] and goal["progress"] == 0
        assert client.patch(_goals(workspace, f"{goal['id']}/"), {"name": ""}, format="json").status_code == 400

    def test_others_see_it_but_only_owners_and_admins_change_it(self, workspace):
        _, client = _user(workspace)
        other, other_client = _user(workspace)
        _, admin = _user(workspace, workspace_role=20)
        goal = _make(client, workspace)
        url = _goals(workspace, f"{goal['id']}/")
        assert len(other_client.get(_goals(workspace)).data) == 1
        assert other_client.patch(url, {"name": "x"}, format="json").status_code == 403
        assert _target(other_client, workspace, goal, type="done").status_code == 403
        assert other_client.delete(url).status_code == 403
        assert admin.patch(url, {"owner_ids": [str(other.id)]}, format="json").status_code == 200
        assert other_client.patch(url, {"name": "x"}, format="json").data["name"] == "x"

    def test_a_private_goal_is_hidden(self, workspace):
        _, client = _user(workspace)
        _, admin = _user(workspace, workspace_role=20)
        goal = _make(client, workspace, is_private=True)
        assert admin.get(_goals(workspace)).data == []
        assert admin.delete(_goals(workspace, f"{goal['id']}/")).status_code == 404

    def test_guests_and_others_have_no_access(self, workspace):
        guest, guest_client = _user(workspace, workspace_role=5)
        assert guest_client.get(_goals(workspace)).status_code == 403
        _, outsider = _user(Workspace.objects.create(name="Other", slug="other", owner=workspace.owner))
        assert outsider.get(_goals(workspace)).status_code == 403
        _, client = _user(workspace)
        data = {"name": "x", "owner_ids": [str(guest.id)]}
        assert client.post(_goals(workspace), data, format="json").status_code == 400
        assert not Goal.objects.exists()


@pytest.mark.contract
@pytest.mark.django_db
class TestTargets:
    def test_progress_is_the_average(self, workspace):
        _, client = _user(workspace)
        goal = _make(client, workspace)
        _target(client, workspace, goal, type="number", start=0, end=200, current=50, unit="visits")
        # It can also go down
        _target(client, workspace, goal, type="money", start=100, end=0, current=25)
        data = _target(client, workspace, goal, type="done", current=1).data
        assert [target["progress"] for target in data["targets"]] == [0.25, 0.75, 1]
        assert round(data["progress"], 4) == 0.6667
        first = _goals(workspace, f"{goal['id']}/targets/{data['targets'][0]['id']}/")
        assert client.patch(first, {"current": 500}, format="json").data["targets"][0]["progress"] == 1
        assert client.patch(first, {"end": 0}, format="json").status_code == 400
        assert client.patch(first, {"type": "done"}, format="json").status_code == 400
        assert len(client.delete(first).data["targets"]) == 2

    def test_a_number_needs_a_way_to_go(self, workspace):
        _, client = _user(workspace)
        goal = _make(client, workspace)
        assert _target(client, workspace, goal, type="number", start=5, end=5).status_code == 400
        assert _target(client, workspace, goal, type="other").status_code == 400

    def test_tasks_of_lists_count(self, space):
        workspace = space.workspace
        _, client = _member(space)
        todo, done = (
            State.objects.get(project=space, group="unstarted"),
            State.objects.get(project=space, group="completed"),
        )
        gone = State.objects.create(name="Cancelled", project=space, group="cancelled", color="#000000")
        module = Module.objects.create(name="Launch", project=space)
        for state in (todo, done, done, gone, todo):
            issue = Issue.objects.create(name="x", project=space, state=state)
            ModuleIssue.objects.create(module=module, issue=issue, project=space)
        goal = _make(client, workspace)
        target = _target(client, workspace, goal, type="tasks", list_ids=[str(module.id)]).data["targets"][0]
        assert (target["current"], target["end"], target["progress"]) == (2, 4, 0.5)

    def test_only_lists_of_ones_own_spaces(self, space):
        _, client = _member(space)
        hidden_space = Project.objects.create(name="Hidden", identifier="HID", workspace=space.workspace)
        hidden = Module.objects.create(name="x", project=hidden_space)
        mine = Module.objects.create(name="y", project=space)
        goal = _make(client, space.workspace)
        assert _target(client, space.workspace, goal, type="tasks", list_ids=[str(hidden.id)]).status_code == 400
        assert _target(client, space.workspace, goal, type="tasks").status_code == 400
        target = _target(client, space.workspace, goal, type="tasks", list_ids=[str(mine.id)]).data["targets"][0]
        Target.objects.get(pk=target["id"]).lists.add(hidden)
        # Saving again keeps the list that this person can't see
        url = _goals(space.workspace, f"{goal['id']}/targets/{target['id']}/")
        both = {"list_ids": [str(mine.id), str(hidden.id)]}
        assert len(client.patch(url, both, format="json").data["targets"][0]["list_ids"]) == 2
