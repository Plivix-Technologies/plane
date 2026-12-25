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

MODELS = ("ProjectUserProperty", "ModuleUserProperties", "CycleUserProperties")


def replace(apps, filters, properties):
    for name in MODELS:
        rows = apps.get_model("db", name).objects
        rows.filter(display_filters=filters[0]).update(display_filters=filters[1])
        rows.filter(display_properties=properties[0]).update(display_properties=properties[1])


def forwards(apps, schema_editor):
    replace(apps, (OLD_FILTERS, NEW_FILTERS), (OLD_PROPERTIES, NEW_PROPERTIES))


def backwards(apps, schema_editor):
    replace(apps, (NEW_FILTERS, OLD_FILTERS), (NEW_PROPERTIES, OLD_PROPERTIES))


class Migration(migrations.Migration):
    dependencies = [("plivix", "0001_initial")]

    operations = [migrations.RunPython(forwards, backwards)]
