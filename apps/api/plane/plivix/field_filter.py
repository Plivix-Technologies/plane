# SPDX-License-Identifier: AGPL-3.0-only

from uuid import UUID

from django.apps import apps

FILLED = "*"
EMPTY = "-"


def filter_plivix_field(params, issue_filter, method, prefix=""):
    """Tasks by a field of their space: `<field id>:<value>`, where `*` is any value and `-` is none."""
    field_id, _, value = str(params.get("plivix_field") or "").partition(":")
    try:
        field = apps.get_model("plivix", "Field").objects.filter(pk=UUID(field_id)).first()
    except ValueError:
        return issue_filter
    # A field that was deleted no longer filters anything
    if field is None or not value:
        return issue_filter

    filled = field.values.all()
    if field.type == "checkbox":
        filled = filled.filter(value=True)
    if value == EMPTY:
        tasks = apps.get_model("db", "Issue").objects.filter(project_id=field.project_id)
        issue_filter[f"{prefix}id__in"] = tasks.exclude(pk__in=filled.values("issue_id")).values("id")
    else:
        chosen = filled if value == FILLED else filled.filter(value=value)
        issue_filter[f"{prefix}id__in"] = chosen.values("issue_id")
    return issue_filter
