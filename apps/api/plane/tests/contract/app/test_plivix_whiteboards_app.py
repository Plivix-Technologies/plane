# SPDX-License-Identifier: AGPL-3.0-only

"""Contract tests for whiteboards, which Plivix adds to Plane."""

import time
from uuid import uuid4

import pytest

from plane.db.models import FileAsset
from plane.plivix.models import Whiteboard
from plane.tests.contract.app.test_plivix_app import _user


def _boards(workspace, rest=""):
    return f"/api/workspaces/{workspace.slug}/whiteboards/{rest}"


def _make(client, workspace, **rest):
    response = client.post(_boards(workspace), {"name": "Ideas", **rest}, format="json")
    assert response.status_code == 201, response.data
    return response.data["id"]


def _element(key="a", version=1, nonce=5, **rest):
    now = int(time.time() * 1000)
    return {"id": key, "type": "rectangle", "version": version, "versionNonce": nonce, "updated": now, "x": 1, **rest}


def _save(client, workspace, board, *elements, after=0, **rest):
    data = {"after": after, "elements": elements, **rest}
    return client.post(_boards(workspace, f"{board}/scene/"), data, format="json")


@pytest.mark.contract
@pytest.mark.django_db
class TestWhiteboards:
    def test_two_people_draw_on_one_board(self, workspace):
        _, client = _user(workspace)
        _, other = _user(workspace)
        board = _make(client, workspace)
        assert _save(client, workspace, board, _element("a")).data["revision"] == 1
        # Who saves also gets what others drew
        answer = _save(other, workspace, board, _element("b")).data
        assert {element["id"] for element in answer["elements"]} == {"a", "b"}
        scene = client.get(_boards(workspace, f"{board}/scene/?after=1")).data
        assert scene["revision"] == 2 and [element["id"] for element in scene["elements"]] == ["b"]
        assert client.get(_boards(workspace, f"{board}/scene/?after=2")).data["elements"] == []

    def test_the_newer_version_of_an_element_stays(self, workspace):
        _, client = _user(workspace)
        board = _make(client, workspace)
        _save(client, workspace, board, _element(version=3, nonce=5, x=3))
        assert _save(client, workspace, board, _element(version=2, x=2)).data["elements"][0]["x"] == 3
        assert _save(client, workspace, board, _element(version=3, nonce=9, x=9)).data["revision"] == 1
        assert _save(client, workspace, board, _element(version=3, nonce=1, x=1)).data["elements"][0]["x"] == 1

    def test_deleted_elements_go_after_a_while(self, workspace):
        _, client = _user(workspace)
        board = _make(client, workspace)
        _save(client, workspace, board, _element("old", isDeleted=True, updated=1), _element("new", isDeleted=True))
        _save(client, workspace, board, _element("b"))
        assert set(Whiteboard.objects.get(pk=board).elements) == {"new", "b"}

    def test_broken_drawings_are_refused(self, workspace):
        _, client = _user(workspace)
        board = _make(client, workspace)
        for elements in (["x"], [{"id": "a"}], [_element(version="many")]):
            assert _save(client, workspace, board, *elements).status_code == 400
        assert client.get(_boards(workspace, f"{board}/scene/?after=x")).status_code == 400

    def test_pictures_are_uploads_of_the_workspace(self, workspace):
        user, client = _user(workspace)
        board = _make(client, workspace)
        assert _save(client, workspace, board, files={"f": str(uuid4())}).status_code == 400
        asset = FileAsset.objects.create(workspace=workspace, user=user, asset="x.png", size=1)
        assert _save(client, workspace, board, files={"f": str(asset.id)}).data["files"] == {"f": str(asset.id)}

    def test_a_private_board_is_only_for_who_made_it(self, workspace):
        _, client = _user(workspace)
        _, admin = _user(workspace, workspace_role=20)
        board = _make(client, workspace, is_private=True)
        assert admin.get(_boards(workspace)).data == []
        assert admin.get(_boards(workspace, f"{board}/scene/")).status_code == 404
        assert _save(admin, workspace, board, _element()).status_code == 404
        assert client.get(_boards(workspace, f"{board}/scene/")).status_code == 200

    def test_who_changes_and_deletes(self, workspace):
        _, client = _user(workspace)
        _, other = _user(workspace)
        _, guest = _user(workspace, workspace_role=5)
        board = _make(client, workspace)
        url = _boards(workspace, f"{board}/")
        assert other.patch(url, {"name": "Plan"}, format="json").data["name"] == "Plan"
        assert other.patch(url, {"is_private": True}, format="json").status_code == 403
        assert other.delete(url).status_code == 403
        assert guest.get(_boards(workspace)).status_code == 403
        assert client.delete(url).status_code == 204
