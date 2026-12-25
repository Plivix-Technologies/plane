"""
People who joined before the new look still have Plane's first display settings saved. This gives them the new
defaults (tasks grouped by status; a short set of columns), but only where nobody has changed those settings.
It touches how lists are shown, never a task, a space or a list. It is safe to run again.
"""

from django.db import migrations

OLD_FILTERS = {
    "group_by": None,
    "order_by": "-created_at",
    "type": None,
    "sub_issue": True,
    "show_empty_groups": True,
    "layout": "list",
    "calendar_date_range": "",
}
NEW_FILTERS = {**OLD_FILTERS, "group_by": "state", "order_by": "sort_order"}

OLD_PROPERTIES = {
    "assignee": True,
    "attachment_count": True,
    "created_on": True,
    "due_date": True,
    "estimate": True,
    "key": True,
    "labels": True,
    "link": True,
    "priority": True,
    "start_date": True,
    "state": True,
    "sub_issue_count": True,
    "updated_on": True,
}
NEW_PROPERTIES = {**OLD_PROPERTIES, "estimate": False, "key": False, "start_date": False}

# In a space, a subtask is shown under its parent. A list keeps showing it on its own, as its parent can be elsewhere.
NEW_SPACE_FILTERS = {**NEW_FILTERS, "sub_issue": False}

MODELS = ("ProjectUserProperty", "ModuleUserProperties", "CycleUserProperties")


def replace(apps, is_forwards, properties):
    for name in MODELS:
        rows = apps.get_model("db", name).objects
        filters = (OLD_FILTERS, NEW_SPACE_FILTERS if name == "ProjectUserProperty" else NEW_FILTERS)
        old, new = filters if is_forwards else filters[::-1]
        rows.filter(display_filters=old).update(display_filters=new)
        rows.filter(display_properties=properties[0]).update(display_properties=properties[1])


def forwards(apps, schema_editor):
    replace(apps, True, (OLD_PROPERTIES, NEW_PROPERTIES))


def backwards(apps, schema_editor):
    replace(apps, False, (NEW_PROPERTIES, OLD_PROPERTIES))


class Migration(migrations.Migration):
    dependencies = [("plivix", "0001_initial")]

    operations = [migrations.RunPython(forwards, backwards)]
