# SPDX-License-Identifier: AGPL-3.0-only

"""Web push: a message to a browser that is closed, through the push service of its maker (RFC 8030, 8291, 8292)."""

import base64
import hashlib
import os
import time
from urllib.parse import urlsplit

import jwt
import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings

# The push services of Chrome, Safari, Firefox and Edge. The address comes from the browser, so nothing else is called.
PUSH_HOSTS = (
    "fcm.googleapis.com",
    ".push.apple.com",
    ".push.services.mozilla.com",
    ".notify.windows.com",
)
P256_ORDER = int("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551", 16)
RECORD_SIZE = 4096
ONE_DAY = 24 * 60 * 60


def is_push_service(endpoint):
    try:
        url = urlsplit(endpoint)
        host = url.hostname or ""
        return (
            url.scheme == "https"
            and url.port in (None, 443)
            and not url.username
            and any(host.endswith(name) if name.startswith(".") else host == name for name in PUSH_HOSTS)
        )
    except ValueError:
        return False


def decode(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _public_bytes(key):
    return key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def server_key():
    """The key that proves to push services who we are. It comes from SECRET_KEY, so there is no extra secret."""
    seed = hashlib.sha512(b"plivix web push:" + settings.SECRET_KEY.encode()).digest()
    return ec.derive_private_key(int.from_bytes(seed, "big") % (P256_ORDER - 1) + 1, ec.SECP256R1())


def public_key():
    return encode(_public_bytes(server_key().public_key()))


def _derive(secret, salt, info, length):
    return HKDF(algorithm=hashes.SHA256(), length=length, salt=salt, info=info).derive(secret)


def encrypt(message, p256dh, auth, private_key=None, salt=None):
    """Only the browser can read the result. Tests pass the key and salt of the example in RFC 8291."""
    private_key = private_key or ec.generate_private_key(ec.SECP256R1())
    salt = salt or os.urandom(16)
    browser_key = decode(p256dh)
    our_key = _public_bytes(private_key.public_key())
    shared = private_key.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), browser_key))
    secret = _derive(shared, decode(auth), b"WebPush: info\x00" + browser_key + our_key, 32)
    key = _derive(secret, salt, b"Content-Encoding: aes128gcm\x00", 16)
    nonce = _derive(secret, salt, b"Content-Encoding: nonce\x00", 12)
    header = salt + RECORD_SIZE.to_bytes(4, "big") + bytes([len(our_key)]) + our_key
    return header + AESGCM(key).encrypt(nonce, message + b"\x02", None)


def send(endpoint, p256dh, auth, message):
    """Returns False when the browser no longer wants notifications, so its row can go."""
    if not is_push_service(endpoint):
        return False
    url = urlsplit(endpoint)
    token = jwt.encode(
        {
            "aud": f"https://{url.netloc}",
            "exp": int(time.time()) + ONE_DAY // 2,
            "sub": settings.WEB_URL or "http://localhost",
        },
        server_key(),
        algorithm="ES256",
    )
    response = requests.post(
        endpoint,
        data=encrypt(message, p256dh, auth),
        headers={
            "Authorization": f"vapid t={token}, k={public_key()}",
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "TTL": str(ONE_DAY),
            "Urgency": "high",
        },
        timeout=10,
        allow_redirects=False,
    )
    if response.status_code in (404, 410):
        return False
    response.raise_for_status()
    return True
