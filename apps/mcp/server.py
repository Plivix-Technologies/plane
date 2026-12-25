# SPDX-License-Identifier: AGPL-3.0-only
"""Connects Claude (and other MCP clients) to this Plane.

The tools come from Plane's own MIT-licensed package, plane-mcp-server. Its sign-in needs an OAuth
service that only Plane's paid editions have, so this file adds one: the person signs in to Plane as
usual, picks a workspace on our consent page, and the client gets a token. Behind that token is a Plane
API token of that person, kept encrypted in Redis, so Claude can do exactly what the person can.
They can cut the connection at any time in Plane: profile settings, personal access tokens.
"""

import base64
import hashlib
import hmac
import html
import os
import secrets
import time
from urllib.parse import urlparse

import httpx
from cryptography.fernet import Fernet
from fastmcp import FastMCP
from fastmcp.server.auth.auth import AccessToken, OAuthProvider
from fastmcp.server.auth.redirect_validation import validate_redirect_uri
from key_value.aio.wrappers.encryption import FernetEncryptionWrapper
from mcp.server.auth.provider import (
    AuthorizationCode,
    AuthorizationParams,
    RefreshToken,
    RegistrationError,
    TokenError,
    construct_redirect_uri,
)
from mcp.server.auth.settings import ClientRegistrationOptions, RevocationOptions
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
from plane_mcp.instructions import SERVER_INSTRUCTIONS
from plane_mcp.middleware import CoerceArguments, ValidateActionArguments
from plane_mcp.server import get_allowed_client_redirect_uris
from plane_mcp.storage import build_token_store
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, PlainTextResponse, RedirectResponse, Response
from starlette.routing import Mount, Route

PUBLIC_URL = os.environ["PUBLIC_URL"].rstrip("/")
API_URL = os.environ["PLANE_INTERNAL_BASE_URL"].rstrip("/")
SECRET = os.environ["SECRET_KEY"].encode()

SCOPES = ["read", "write"]
CODE_SECONDS = 300
ACCESS_SECONDS = 3600
REFRESH_SECONDS = 60 * 86400

# Resources of the package that Plane's Community Edition has an API for
RESOURCES = {
    "cycle",
    "get_pql_reference",
    "intake",
    "label",
    "member",
    "module",
    "project",
    "project_estimate",
    "state",
    "workitem",
    "workitem_activity",
    "workitem_attachment",
    "workitem_comment",
    "workitem_link",
    "workspace",
}


def derive(purpose: str) -> bytes:
    return hmac.new(SECRET, purpose.encode(), hashlib.sha256).digest()


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class Store:
    """Short-lived records, encrypted. Tokens are only ever used as a hash in the key."""

    def __init__(self):
        key = base64.urlsafe_b64encode(derive("mcp-storage"))
        self.kv = FernetEncryptionWrapper(key_value=build_token_store(), fernet=Fernet(key))

    async def put(self, kind: str, key: str, value: dict, ttl: int) -> None:
        await self.kv.put(key=digest(key), value=value, collection=f"mcp-{kind}", ttl=ttl)

    async def get(self, kind: str, key: str) -> dict | None:
        return await self.kv.get(key=digest(key), collection=f"mcp-{kind}")

    async def take(self, kind: str, key: str) -> dict | None:
        """Reads a record that may be used only once. Only one caller gets True from the delete."""
        value = await self.get(kind, key)
        return value if value and await self.drop(kind, digest(key)) else None

    async def drop(self, kind: str, key_hash: str) -> bool:
        return await self.kv.delete(key=key_hash, collection=f"mcp-{kind}")


class PlaneSignIn(OAuthProvider):
    def __init__(self, store: Store):
        super().__init__(
            base_url=f"{PUBLIC_URL}/mcp/auth",
            resource_base_url=PUBLIC_URL,
            required_scopes=SCOPES,
            client_registration_options=ClientRegistrationOptions(
                enabled=True, valid_scopes=SCOPES, default_scopes=SCOPES
            ),
            revocation_options=RevocationOptions(enabled=True),
        )
        self.store = store

    # Clients
    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        data = await self.store.get("client", client_id)
        return OAuthClientInformationFull.model_validate(data) if data else None

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        allowed = get_allowed_client_redirect_uris()
        if not all(validate_redirect_uri(str(uri), allowed) for uri in client_info.redirect_uris or []):
            raise RegistrationError("invalid_redirect_uri", "This app is not allowed to connect.")
        await self.store.put("client", client_info.client_id, client_info.model_dump(mode="json"), 86400)

    # Sign-in: remember the request, then ask the person on our own page
    async def authorize(self, client: OAuthClientInformationFull, params: AuthorizationParams) -> str:
        txn = secrets.token_urlsafe(32)
        await self.store.put(
            "txn",
            txn,
            {"client_id": client.client_id, "client_name": client.client_name, **params.model_dump(mode="json")},
            900,
        )
        return f"{PUBLIC_URL}/mcp/auth/connect?txn={txn}"

    # Codes and tokens
    async def load_authorization_code(self, client, authorization_code: str) -> AuthorizationCode | None:
        data = await self.store.get("code", authorization_code)
        if not data or data["code"]["client_id"] != client.client_id:
            return None
        return AuthorizationCode(code=authorization_code, **data["code"])

    async def exchange_authorization_code(self, client, authorization_code: AuthorizationCode) -> OAuthToken:
        data = await self.store.take("code", authorization_code.code)
        if not data:
            raise TokenError("invalid_grant", "This code was already used.")
        return await self.issue(client.client_id, data["grant"])

    async def issue(self, client_id: str, grant: dict) -> OAuthToken:
        access, refresh = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        record = {"client_id": client_id, "grant": grant, "access": digest(access)}
        await self.store.put("access", access, {**record, "expires": int(time.time()) + ACCESS_SECONDS}, ACCESS_SECONDS)
        await self.store.put("refresh", refresh, record, REFRESH_SECONDS)
        return OAuthToken(access_token=access, refresh_token=refresh, expires_in=ACCESS_SECONDS, scope=" ".join(SCOPES))

    async def load_refresh_token(self, client, refresh_token: str) -> RefreshToken | None:
        data = await self.store.get("refresh", refresh_token)
        if not data or data["client_id"] != client.client_id:
            return None
        return RefreshToken(token=refresh_token, client_id=client.client_id, scopes=SCOPES)

    async def exchange_refresh_token(self, client, refresh_token: RefreshToken, scopes: list[str]) -> OAuthToken:
        data = await self.store.take("refresh", refresh_token.token)
        if not data or not await api_token_works(data["grant"]["api_token"]):
            raise TokenError("invalid_grant", "The connection was removed. Connect again.")
        return await self.issue(client.client_id, data["grant"])

    async def load_access_token(self, token: str) -> AccessToken | None:
        data = await self.store.get("access", token)
        if not data or data["expires"] < time.time():
            return None
        grant = data["grant"]
        # The package's tools read the Plane token and the workspace from here
        return AccessToken(
            token=grant["api_token"],
            client_id=data["client_id"],
            scopes=SCOPES,
            expires_at=data["expires"],
            claims={
                "auth_method": "api_key_header",
                "sub": grant["user_id"],
                "workspace_slug": grant["workspace_slug"],
                "workspace": {"slug": grant["workspace_slug"], "name": grant["workspace_name"]},
            },
        )

    async def revoke_token(self, token) -> None:
        for kind in ("access", "refresh"):
            data = await self.store.take(kind, token.token)
            if data:
                await self.store.drop("access", data["access"])


async def api_token_works(api_token: str) -> bool:
    async with httpx.AsyncClient(base_url=API_URL, timeout=15) as api:
        return (await api.get("/api/v1/users/me/", headers={"X-Api-Key": api_token})).status_code == 200


def page(title: str, body: str, status: int = 200) -> HTMLResponse:
    return HTMLResponse(
        f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>{title}</title><style>
body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f3f9;color:#1f1d29;
font:16px/1.5 system-ui,sans-serif}}main{{background:#fff;border:1px solid #e4e2ee;border-radius:12px;
padding:32px;max-width:400px;margin:16px}}h1{{font-size:20px;margin:0 0 12px}}select,button,a.button{{
box-sizing:border-box;width:100%;padding:10px 12px;border-radius:8px;font:inherit;margin-top:12px;
display:block;text-align:center;text-decoration:none}}select{{border:1px solid #e4e2ee;text-align:left}}
button,a.button{{border:0;background:#2c2163;color:#fff;cursor:pointer}}
button.no,a.no{{background:#eeecf6;color:#1f1d29}}small{{color:#6b6880}}</style></head>
<body><main><h1>{title}</h1>{body}</main></body></html>""",
        status_code=status,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "same-origin",
            "X-Frame-Options": "DENY",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        },
    )


def make_connect_page(store: Store):
    async def connect(request: Request) -> Response:
        try:
            return await answer(request)
        except httpx.TransportError:
            return page("Plivix Tasks is not answering", "<p>Wait a minute, then reload this page.</p>", 503)

    async def answer(request: Request) -> Response:
        form = await request.form() if request.method == "POST" else {}
        txn = str(form.get("txn") or request.query_params.get("txn", ""))
        pending = await store.get("txn", txn) if txn else None
        if not pending:
            return page("This link has expired", "<p>Go back to the app and connect again.</p>", 400)

        cookies = {"Cookie": request.headers.get("cookie", "")}
        async with httpx.AsyncClient(base_url=API_URL, headers=cookies, timeout=15) as api:
            me = await api.get("/api/users/me/")
            if me.status_code != 200:
                here = html.escape(f"/mcp/auth/connect?txn={txn}")
                return page(
                    "Sign in first",
                    "<p>Sign in to Plivix Tasks in a new tab, then come back here.</p>"
                    '<a class="button" href="/" target="_blank" rel="noopener">Sign in</a>'
                    f'<a class="button no" href="{here}">I have signed in</a>',
                )
            user = me.json()
            workspaces = (await api.get("/api/users/me/workspaces/")).json()
            seal = hmac.new(derive("mcp-consent"), f"{txn}|{user['id']}".encode(), hashlib.sha256).hexdigest()

            if request.method == "GET":
                if not workspaces:
                    return page("No workspace yet", "<p>Create a workspace in Plivix Tasks first.</p>")
                name = html.escape(pending.get("client_name") or "An app")
                host = html.escape(urlparse(pending["redirect_uri"]).netloc)
                options = "".join(
                    f'<option value="{html.escape(w["slug"])}">{html.escape(w["name"])}</option>' for w in workspaces
                )
                return page(
                    f"Connect {name}?",
                    f"<p><b>{name}</b> ({host}) will be able to read and change projects and tasks as "
                    f"<b>{html.escape(user['email'])}</b>.</p><form method='post' action='/mcp/auth/connect'>"
                    f"<input type='hidden' name='txn' value='{html.escape(txn)}'>"
                    f"<input type='hidden' name='seal' value='{seal}'>"
                    f"<label>Workspace<select name='workspace'>{options}</select></label>"
                    "<button name='answer' value='yes'>Connect</button>"
                    "<button name='answer' value='no' class='no'>Cancel</button></form>"
                    "<p><small>Only continue if you just started this yourself.</small></p>",
                )

            if not hmac.compare_digest(str(form.get("seal", "")), seal):
                return page("Please try again", "<p>Go back to the app and connect again.</p>", 403)
            pending = await store.take("txn", txn)
            if not pending:
                return page("This link has expired", "<p>Go back to the app and connect again.</p>", 400)
            if form.get("answer") != "yes":
                url = construct_redirect_uri(pending["redirect_uri"], error="access_denied", state=pending["state"])
                return RedirectResponse(url, 303)
            workspace = next((w for w in workspaces if w["slug"] == form.get("workspace")), None)
            if not workspace:
                return page("Unknown workspace", "<p>Go back to the app and connect again.</p>", 400)
            created = await api.post(
                "/api/users/api-tokens/",
                json={
                    "label": f"{(pending.get('client_name') or 'App')[:60]} connector",
                    "description": f"Made when connecting to {workspace['name']}. Delete it to disconnect.",
                },
            )
            if created.status_code != 201:
                return page("Could not connect", "<p>Plivix Tasks refused to make a token. Try again.</p>", 502)

        # Anyone can register an app, so only the ones a person connected are kept for long
        client = await store.get("client", pending["client_id"])
        if client:
            await store.put("client", pending["client_id"], client, 365 * 86400)
        code = secrets.token_urlsafe(32)
        await store.put(
            "code",
            code,
            {
                "code": {
                    "client_id": pending["client_id"],
                    "redirect_uri": pending["redirect_uri"],
                    "redirect_uri_provided_explicitly": pending["redirect_uri_provided_explicitly"],
                    "code_challenge": pending["code_challenge"],
                    "resource": pending.get("resource"),
                    "scopes": SCOPES,
                    "expires_at": time.time() + CODE_SECONDS,
                },
                "grant": {
                    "api_token": created.json()["token"],
                    "user_id": user["id"],
                    "workspace_slug": workspace["slug"],
                    "workspace_name": workspace["name"],
                },
            },
            CODE_SECONDS,
        )
        return RedirectResponse(construct_redirect_uri(pending["redirect_uri"], code=code, state=pending["state"]), 303)

    return connect


def build_app() -> Starlette:
    from plane_mcp.toolkit import StripOutputSchemas
    from plane_mcp.tools import registry

    store = Store()
    auth = PlaneSignIn(store)
    mcp = FastMCP("Plivix Tasks", instructions=SERVER_INSTRUCTIONS, website_url=PUBLIC_URL, auth=auth)
    mcp.add_middleware(CoerceArguments())
    mcp.add_middleware(ValidateActionArguments())
    for module in registry.RESOURCES:
        if module.__name__.rsplit(".", 1)[-1] in RESOURCES:
            module.register(mcp)
    mcp.add_transform(StripOutputSchemas())

    mcp_app = mcp.http_app(path="/mcp", stateless_http=True)
    return Starlette(
        routes=[
            Route("/mcp/health", lambda request: PlainTextResponse("ok")),
            Route("/mcp/auth/connect", make_connect_page(store), methods=["GET", "POST"]),
            *auth.get_well_known_routes(mcp_path="/mcp"),
            Mount("/mcp/auth", routes=auth.get_routes(mcp_path="/mcp")),
            Mount("/", app=mcp_app),
        ],
        lifespan=mcp_app.lifespan,
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(build_app(), host="0.0.0.0", port=8211, access_log=False)
