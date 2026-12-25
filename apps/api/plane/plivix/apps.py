# SPDX-License-Identifier: AGPL-3.0-only

from django.apps import AppConfig


class PlivixConfig(AppConfig):
    """What Plivix adds to Plane. It has its own tables and migrations, so a newer Plane can't clash with them."""

    name = "plane.plivix"
