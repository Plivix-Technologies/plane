# SPDX-License-Identifier: AGPL-3.0-only

"""Brings a repeating task back when it is done."""

import json
from datetime import timedelta
from zoneinfo import ZoneInfo

from celery import shared_task
from dateutil.relativedelta import relativedelta
from django.db import transaction
from django.utils import timezone

from plane.db.models import Issue, IssueAssignee, IssueLabel, ModuleIssue, State

from .models import Checklist, ChecklistItem, FieldValue, Repeat


def next_date(date, unit, every, today):
    """The first date of the rhythm after `date` that is not in the past."""
    step = 0
    while True:
        step += every
        if unit == Repeat.Unit.WEEKDAY:
            result = date
            for _ in range(step):
                result += timedelta(days=1)
                while result.weekday() > 4:
                    result += timedelta(days=1)
        else:
            # Always counted from the first date, so 31 January leads to 28 February and then 31 March
            result = date + relativedelta(**{f"{unit}s": step})
        if result >= today:
            return result


def _opening_status(project_id):
    states = State.objects.filter(project_id=project_id, is_triage=False)
    return (
        states.filter(default=True).exclude(group__in=["completed", "cancelled"]).first()
        or states.filter(group__in=["unstarted", "backlog"]).order_by("-group", "sequence").first()
    )


def _copy_task(task, **dates):
    """The next task: the same work, not started, without the comments and history of the last one."""
    copy = Issue(
        project_id=task.project_id,
        workspace_id=task.workspace_id,
        parent_id=task.parent_id,
        name=task.name,
        description_json=task.description_json,
        description_html=task.description_html,
        description_binary=task.description_binary,
        priority=task.priority,
        estimate_point_id=task.estimate_point_id,
        type_id=task.type_id,
        **dates,
    )
    copy.save(created_by_id=task.created_by_id)
    shared = {
        "issue": copy,
        "project_id": task.project_id,
        "workspace_id": task.workspace_id,
        "created_by_id": task.created_by_id,
    }
    IssueAssignee.objects.bulk_create(
        IssueAssignee(assignee_id=id, **shared)
        for id in IssueAssignee.objects.filter(issue=task).values_list("assignee_id", flat=True)
    )
    IssueLabel.objects.bulk_create(
        IssueLabel(label_id=id, **shared)
        for id in IssueLabel.objects.filter(issue=task).values_list("label_id", flat=True)
    )
    ModuleIssue.objects.bulk_create(
        ModuleIssue(module_id=id, **shared)
        for id in ModuleIssue.objects.filter(issue=task).values_list("module_id", flat=True)
    )
    FieldValue.objects.bulk_create(
        FieldValue(issue=copy, field_id=field_id, value=value)
        for field_id, value in task.plivix_field_values.values_list("field_id", "value")
    )
    for checklist in task.plivix_checklists.prefetch_related("items"):
        new_checklist = Checklist.objects.create(
            issue=copy, name=checklist.name, sort_order=checklist.sort_order, created_by_id=checklist.created_by_id
        )
        ChecklistItem.objects.bulk_create(
            ChecklistItem(
                checklist=new_checklist,
                name=item.name,
                assignee_id=item.assignee_id,
                sort_order=item.sort_order,
                created_by_id=item.created_by_id,
            )
            for item in checklist.items.all()
        )
    return copy


@shared_task
def repeat_task(issue_id, actor_id):
    from plane.bgtasks.issue_activities_task import issue_activity

    with transaction.atomic():
        # The lock and the check of the status keep two changes at once from repeating it twice
        repeat = Repeat.objects.select_for_update().filter(issue_id=issue_id).first()
        task = Issue.objects.filter(pk=issue_id).select_related("state", "project").first() if repeat else None
        if not task or not task.state or task.state.group != "completed" or task.archived_at:
            return
        status = _opening_status(task.project_id)
        if not status:
            return

        today = timezone.now().astimezone(ZoneInfo(task.project.timezone or "UTC")).date()
        due = next_date(task.target_date or today, repeat.unit, repeat.every, today)
        start = due - (task.target_date - task.start_date) if task.start_date and task.target_date else None

        if repeat.new_task:
            copy = _copy_task(task, state=status, start_date=start, target_date=due)
            repeat.issue = copy
            repeat.save(update_fields=["issue", "updated_at"])
            changes, before, type, changed = {"name": copy.name}, None, "issue.activity.created", copy
        else:
            before = json.dumps(
                {
                    "state_id": str(task.state_id),
                    "start_date": task.start_date and str(task.start_date),
                    "target_date": task.target_date and str(task.target_date),
                }
            )
            task.state = status
            task.target_date = due
            if start:
                task.start_date = start
            task.save(disable_auto_set_user=True)
            ChecklistItem.objects.filter(checklist__issue=task).update(is_done=False)
            changes = {
                "state_id": str(status.id),
                "target_date": str(due),
                **({"start_date": str(start)} if start else {}),
            }
            type, changed = "issue.activity.updated", task

        transaction.on_commit(
            lambda: issue_activity.delay(
                type=type,
                requested_data=json.dumps(changes),
                current_instance=before,
                issue_id=str(changed.id),
                actor_id=str(actor_id),
                project_id=str(changed.project_id),
                epoch=int(timezone.now().timestamp()),
                notification=True,
                # An automation that finishes the task would open it again, without end
                automated=True,
            )
        )
