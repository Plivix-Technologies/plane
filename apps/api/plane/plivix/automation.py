# SPDX-License-Identifier: AGPL-3.0-only

"""Runs the automations of a space: when this happens to a task, then do that."""

import json
from datetime import timedelta
from zoneinfo import ZoneInfo

from celery import shared_task
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import F
from django.utils import timezone
from django.utils.html import escape

from plane.db.models import (
    Issue,
    IssueAssignee,
    IssueComment,
    IssueLabel,
    Label,
    Module,
    ModuleIssue,
    Project,
    ProjectMember,
    State,
)
from plane.utils.exception_logger import log_exception

from .models import Automation

Trigger = Automation.Trigger
# The hour of the day, in the time zone of the space, at which "the due date arrives"
DUE_DATE_HOUR = 8

# The field of an activity, and the trigger for what it adds or changes and for what it takes away
FIELD_TRIGGERS = {
    "state": (Trigger.STATUS, None),
    "priority": (Trigger.PRIORITY, None),
    "assignees": (Trigger.ASSIGNEE_ADDED, Trigger.ASSIGNEE_REMOVED),
    "labels": (Trigger.TAG_ADDED, Trigger.TAG_REMOVED),
    "modules": (Trigger.LIST_ADDED, None),
    "start_date": (Trigger.START_DATE, None),
    "target_date": (Trigger.DUE_DATE, None),
    "comment": (Trigger.COMMENT, None),
}


def events_of(type, activities):
    """What happened to a task, as (trigger, from, to), read from its new history."""
    if type == "issue.activity.created":
        return [(Trigger.CREATED, None, None)]
    events = []
    for activity in activities:
        added, removed = FIELD_TRIGGERS.get(activity.field, (None, None))
        if not added or activity.verb == "deleted" or (added == Trigger.COMMENT and activity.verb != "created"):
            continue
        if added == Trigger.PRIORITY:
            before, after = activity.old_value or "none", activity.new_value or "none"
        else:
            before, after = (value and str(value) for value in (activity.old_identifier, activity.new_identifier))
        if removed and not after:
            events.append((removed, None, before))
        else:
            events.append((added, before, after))
    return events


def start_automations(type, activities, issue_id, project_id):
    events = events_of(type, activities)
    if (
        events
        and Automation.objects.filter(
            project_id=project_id, is_active=True, trigger__in={trigger for trigger, *_ in events}
        ).exists()
    ):
        run_automations.delay(str(issue_id), events)


def _matches(automation, events):
    return any(
        trigger == automation.trigger
        and (not automation.trigger_from or before in automation.trigger_from)
        and (not automation.trigger_to or after in automation.trigger_to)
        for trigger, before, after in events
    )


def _ids(model, task, column):
    return [str(id) for id in model.objects.filter(issue=task).values_list(column, flat=True)]


def _fits(task, conditions):
    current = {
        "status": lambda: [str(task.state_id)],
        "priority": lambda: [task.priority or "none"],
        "assignee": lambda: _ids(IssueAssignee, task, "assignee_id"),
        "tag": lambda: _ids(IssueLabel, task, "label_id"),
        "list": lambda: _ids(ModuleIssue, task, "module_id"),
    }
    return all(
        bool(set(current[condition["type"]]()) & set(condition["values"])) != bool(condition.get("is_not"))
        for condition in conditions
    )


def _record(task, actor_id, type, requested, before=None):
    from plane.bgtasks.issue_activities_task import issue_activity

    issue_activity.delay(
        type=type,
        requested_data=json.dumps(requested, cls=DjangoJSONEncoder),
        current_instance=before and json.dumps(before, cls=DjangoJSONEncoder),
        issue_id=str(task.id),
        actor_id=str(actor_id),
        project_id=str(task.project_id),
        epoch=int(timezone.now().timestamp()),
        notification=True,
        # Automations do not start one another, so two of them can't go round in circles
        automated=True,
    )


def _change_people_or_tags(model, column, task, actor_id, add=(), remove=()):
    """The ids before and after."""
    before = _ids(model, task, column)
    model.objects.filter(issue=task, **{f"{column}__in": remove}).delete()
    model.objects.bulk_create(
        [
            model(
                issue=task,
                project_id=task.project_id,
                workspace_id=task.workspace_id,
                created_by_id=actor_id,
                **{column: id},
            )
            for id in add
            if id not in before
        ],
        ignore_conflicts=True,
    )
    return before, _ids(model, task, column)


def _do(task, actions, actor_id, today):
    """Does the actions. What no longer exists, such as a deleted status, is passed over."""
    before, after = {}, {}

    def change(column, value):
        if getattr(task, column) != value:
            before.setdefault(column, getattr(task, column))
            after[column] = value
            setattr(task, column, value)

    def change_ids(key, model, column, **ids):
        old, new = _change_people_or_tags(model, column, task, actor_id, **ids)
        if set(old) != set(new):
            before.setdefault(key, old)
            after[key] = new

    for action in actions:
        kind, value = action["type"], action["value"]
        if kind == "status":
            state = State.objects.filter(pk=value, project_id=task.project_id).first()
            if state and state.id != task.state_id:
                before.setdefault("state_id", task.state_id)
                after["state_id"] = state.id
                task.state = state
        elif kind == "priority":
            change("priority", value)
        elif kind in ("start_date", "due_date"):
            date = None if value is None else today + timedelta(days=value)
            change("start_date" if kind == "start_date" else "target_date", date)
        elif kind == "add_assignees":
            people = ProjectMember.objects.filter(
                project_id=task.project_id, member_id__in=value, role__gte=15, is_active=True
            )
            change_ids("assignee_ids", IssueAssignee, "assignee_id", add=[str(person.member_id) for person in people])
        elif kind == "remove_assignees":
            change_ids("assignee_ids", IssueAssignee, "assignee_id", remove=value)
        elif kind == "add_tags":
            tags = Label.objects.filter(project_id=task.project_id, pk__in=value).values_list("id", flat=True)
            change_ids("label_ids", IssueLabel, "label_id", add=[str(id) for id in tags])
        elif kind == "remove_tags":
            change_ids("label_ids", IssueLabel, "label_id", remove=value)
        elif kind == "add_to_list":
            if Module.objects.filter(pk=value, project_id=task.project_id, archived_at=None).exists():
                old, new = _change_people_or_tags(ModuleIssue, "module_id", task, actor_id, add=[value])
                if set(old) != set(new):
                    _record(task, actor_id, "module.activity.created", {"module_id": value})
        elif kind == "comment":
            comment = IssueComment(
                issue=task,
                project_id=task.project_id,
                workspace_id=task.workspace_id,
                actor_id=actor_id,
                comment_html=f"<p>{escape(value)}</p>",
            )
            comment.save(created_by_id=actor_id)
            _record(
                task,
                actor_id,
                "comment.activity.created",
                {"id": str(comment.id), "comment_html": comment.comment_html},
            )

    # An end before the start is not a plan: the date that was not set by the automation gives way
    if task.start_date and task.target_date and task.start_date > task.target_date:
        change("start_date" if "target_date" in after else "target_date", None)
    if after:
        task.save(disable_auto_set_user=True)
        _record(task, actor_id, "issue.activity.updated", after, before)


def _run(automation, issue_id, today):
    task = (
        Issue.issue_objects.filter(pk=issue_id, project_id=automation.project_id)
        .select_related("state", "project")
        .first()
    )
    if not task or not _fits(task, automation.conditions):
        return
    # Changes are written in the name of the person who made the automation
    _do(task, automation.actions, automation.created_by_id or task.created_by_id, today)
    Automation.objects.filter(pk=automation.pk).update(run_count=F("run_count") + 1, last_run_at=timezone.now())


def _today(project):
    return timezone.now().astimezone(ZoneInfo(project.timezone or "UTC")).date()


@shared_task
def run_automations(issue_id, events):
    project_id = Issue.objects.filter(pk=issue_id).values_list("project_id", flat=True).first()
    for automation in Automation.objects.filter(project_id=project_id, is_active=True).select_related("project"):
        if _matches(automation, events):
            try:
                _run(automation, issue_id, _today(automation.project))
            except Exception as e:
                # One automation that fails must not stop the others
                log_exception(e)


@shared_task
def run_due_date_automations():
    """Every hour: the spaces where the day has just begun."""
    now = timezone.now()
    automations = Automation.objects.filter(is_active=True, trigger=Trigger.DUE_DATE_ARRIVES)
    for project in Project.objects.filter(pk__in=automations.values("project_id"), archived_at=None):
        if now.astimezone(ZoneInfo(project.timezone or "UTC")).hour != DUE_DATE_HOUR:
            continue
        due = (
            Issue.issue_objects.filter(project=project, target_date=_today(project))
            .exclude(state__group__in=["completed", "cancelled"])
            .values_list("id", flat=True)
        )
        for issue_id in due:
            run_automations.delay(str(issue_id), [(Trigger.DUE_DATE_ARRIVES, None, None)])
