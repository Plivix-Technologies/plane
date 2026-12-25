# SPDX-License-Identifier: AGPL-3.0-only

# ruff: noqa: F811  Fixtures of the other test file, asked for by name

"""Contract tests for automations, which Plivix adds to Plane."""

import json
from datetime import datetime, timedelta, timezone as tz
from unittest.mock import patch

import pytest
from django.utils import timezone

from plane.bgtasks.issue_activities_task import issue_activity
from plane.db.models import (
    Issue,
    IssueActivity,
    IssueAssignee,
    IssueComment,
    IssueLabel,
    Label,
    Module,
    ModuleIssue,
    Project,
    State,
)
from plane.plivix.automation import run_automations, run_due_date_automations
from plane.plivix.models import Automation, Repeat
from plane.tests.contract.app.test_plivix_tasks_app import _member, _url, space, task  # noqa: F401


@pytest.fixture
def now():
    """Runs what is sent to the worker at once."""
    with (
        patch.object(run_automations, "delay", side_effect=run_automations),
        patch.object(issue_activity, "delay", side_effect=issue_activity) as activity,
        patch("plane.bgtasks.issue_activities_task.notifications.delay"),
    ):
        yield activity


def _state(space, group):
    return State.objects.get(project=space, group=group)


def _automation(space, user, trigger, actions, **rest):
    return Automation.objects.create(
        project=space, created_by=user, name="Test", trigger=trigger, actions=actions, **rest
    )


def _change(task, user, before, after):
    """What the app does after someone changed a task."""
    issue_activity(
        type="issue.activity.updated",
        requested_data=json.dumps(after),
        current_instance=json.dumps(before),
        issue_id=str(task.id),
        actor_id=str(user.id),
        project_id=str(task.project_id),
        epoch=0,
    )


def _finish(space, task, user):
    before = str(task.state_id)
    task.state = _state(space, "completed")
    task.save()
    _change(task, user, {"state_id": before}, {"state_id": str(task.state_id)})


@pytest.mark.contract
@pytest.mark.django_db
class TestAutomationApi:
    def _data(self, space, **rest):
        return {
            "name": "Done",
            "trigger": "status",
            "trigger_to": [str(_state(space, "completed").id)],
            "actions": [{"type": "priority", "value": "low"}],
            **rest,
        }

    def test_admin_makes_changes_and_deletes(self, space):
        user, client = _member(space, role=20)
        made = client.post(_url(space, rest="automations/"), self._data(space), format="json")
        assert made.status_code == 201, made.data
        assert (made.data["created_by"], made.data["is_active"], made.data["run_count"]) == (user.id, True, 0)
        url = _url(space, rest=f"automations/{made.data['id']}/")
        off = client.patch(url, {"is_active": False}, format="json")
        assert off.data["is_active"] is False
        assert off.data["trigger_to"] == made.data["trigger_to"]
        assert len(client.get(_url(space, rest="automations/")).data) == 1
        assert client.delete(url).status_code == 204
        assert client.get(_url(space, rest="automations/")).data == []

    def test_member_only_looks(self, space):
        _, client = _member(space)
        assert client.get(_url(space, rest="automations/")).status_code == 200
        assert client.post(_url(space, rest="automations/"), self._data(space), format="json").status_code == 403

    def test_nothing_from_another_space_or_half_an_action(self, workspace, space):
        _, client = _member(space, role=20)
        other = Project.objects.create(name="Other", identifier="OTH", workspace=workspace)
        theirs = str(State.objects.create(name="Theirs", project=other, group="started", color="#000000").id)
        for wrong in (
            {"trigger_to": [theirs]},
            {"conditions": [{"type": "status", "values": [theirs]}]},
            {"conditions": [{"type": "priority", "values": []}]},
            {"actions": [{"type": "status", "value": theirs}]},
            {"actions": [{"type": "comment", "value": "  "}]},
            {"actions": [{"type": "due_date", "value": True}]},
            {"actions": [{"type": "add_tags", "value": []}]},
            {"actions": []},
            {"trigger": "full_moon"},
        ):
            answer = client.post(_url(space, rest="automations/"), self._data(space, **wrong), format="json")
            assert answer.status_code == 400, wrong


@pytest.mark.contract
@pytest.mark.django_db
class TestRunAutomations:
    def test_all_actions(self, space, task, now):
        user, _ = _member(space)
        helper, _ = _member(space)
        IssueAssignee.objects.create(issue=task, assignee=user, project=space)
        tag = Label.objects.create(name="finished", project=space)
        module = Module.objects.create(name="Archive", project=space)
        automation = _automation(
            space,
            user,
            "status",
            [
                {"type": "priority", "value": "low"},
                {"type": "add_assignees", "value": [str(helper.id)]},
                {"type": "remove_assignees", "value": [str(user.id)]},
                {"type": "add_tags", "value": [str(tag.id)]},
                {"type": "due_date", "value": 3},
                {"type": "add_to_list", "value": str(module.id)},
                {"type": "comment", "value": "Well <b>done</b>"},
            ],
            trigger_to=[str(_state(space, "completed").id)],
        )
        _finish(space, task, user)

        task.refresh_from_db()
        assert (task.priority, task.target_date) == ("low", timezone.now().date() + timedelta(days=3))
        assert list(IssueAssignee.objects.filter(issue=task).values_list("assignee_id", flat=True)) == [helper.id]
        assert IssueLabel.objects.filter(issue=task, label=tag).exists()
        assert ModuleIssue.objects.filter(issue=task, module=module).exists()
        assert IssueComment.objects.get(issue=task).comment_html == "<p>Well &lt;b&gt;done&lt;/b&gt;</p>"
        history = set(IssueActivity.objects.filter(issue=task).values_list("field", flat=True))
        assert {"state", "priority", "assignees", "labels", "target_date", "modules", "comment"} <= history
        automation.refresh_from_db()
        assert automation.run_count == 1
        assert automation.last_run_at

    def test_only_when_the_change_and_the_task_fit(self, space, task, now):
        user, _ = _member(space)
        todo, done = str(_state(space, "unstarted").id), str(_state(space, "completed").id)
        urgent = [{"type": "priority", "value": "urgent"}]
        _automation(space, user, "status", urgent, trigger_to=[todo])
        _automation(space, user, "status", urgent, trigger_from=[done])
        _automation(space, user, "priority", urgent)
        _automation(space, user, "status", urgent, is_active=False)
        _automation(space, user, "status", urgent, conditions=[{"type": "priority", "values": ["high"]}])
        _automation(
            space, user, "status", urgent, conditions=[{"type": "priority", "values": ["none"], "is_not": True}]
        )
        _finish(space, task, user)
        task.refresh_from_db()
        assert task.priority == "none"

    def test_a_new_task_and_a_new_person(self, space, task, now):
        user, _ = _member(space)
        _automation(space, user, "created", [{"type": "priority", "value": "high"}])
        _automation(
            space,
            user,
            "assignee_added",
            [{"type": "status", "value": str(_state(space, "completed").id)}],
            trigger_to=[str(user.id)],
        )
        issue_activity(
            type="issue.activity.created",
            requested_data=json.dumps({"name": task.name}),
            current_instance=None,
            issue_id=str(task.id),
            actor_id=str(user.id),
            project_id=str(space.id),
            epoch=0,
        )
        task.refresh_from_db()
        assert (task.priority, task.state.group) == ("high", "unstarted")
        _change(task, user, {"assignee_ids": []}, {"assignee_ids": [str(user.id)]})
        task.refresh_from_db()
        assert task.state.group == "completed"
        assert task.completed_at

    def test_automations_do_not_go_round_in_circles(self, space, task, now):
        user, _ = _member(space)
        todo, done = str(_state(space, "unstarted").id), str(_state(space, "completed").id)
        _automation(space, user, "status", [{"type": "status", "value": todo}], trigger_to=[done])
        _automation(space, user, "status", [{"type": "status", "value": done}], trigger_to=[todo])
        _finish(space, task, user)
        task.refresh_from_db()
        assert task.state.group == "unstarted"
        assert sum(Automation.objects.values_list("run_count", flat=True)) == 1

    def test_one_that_fails_does_not_stop_the_next(self, space, task, now):
        user, _ = _member(space)
        gone = str(user.id)
        _automation(space, user, "status", [{"type": "status", "value": gone}, {"type": "no such thing"}])
        _automation(space, user, "status", [{"type": "status", "value": gone}, {"type": "priority", "value": "low"}])
        _finish(space, task, user)
        task.refresh_from_db()
        assert (task.priority, task.state.group) == ("low", "completed")

    def test_the_due_date_arrives_in_the_morning_of_the_space(self, space, task, now):
        user, _ = _member(space)
        Project.objects.filter(pk=space.pk).update(timezone="Asia/Karachi")
        _automation(space, user, "due_date_arrives", [{"type": "priority", "value": "urgent"}])
        later = Issue.objects.create(name="Later", project=space, target_date="2027-01-06")
        Issue.objects.filter(pk=task.pk).update(target_date="2027-01-05")
        for hour, priority in ((2, "none"), (3, "urgent")):
            with patch("plane.plivix.automation.timezone.now", return_value=datetime(2027, 1, 5, hour, tzinfo=tz.utc)):
                run_due_date_automations()
            task.refresh_from_db()
            assert task.priority == priority
        later.refresh_from_db()
        assert later.priority == "none"


@pytest.mark.contract
@pytest.mark.django_db(transaction=True)
def test_a_repeating_task_and_an_automation_do_not_chase_each_other(space, task, now):
    user, _ = _member(space)
    done = str(_state(space, "completed").id)
    Repeat.objects.create(issue=task, unit="day")
    _automation(space, user, "status", [{"type": "status", "value": done}])
    with patch("plane.bgtasks.issue_activities_task.repeat_task.delay") as repeat:
        from plane.plivix.repeat import repeat_task

        repeat.side_effect = repeat_task
        _finish(space, task, user)
    task.refresh_from_db()
    assert task.state.group == "unstarted"
    assert now.call_count < 5
