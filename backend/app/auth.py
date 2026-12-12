from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import SessionLocal, User

PBKDF2_ITERATIONS = 310_000
WORKSPACE_KEY_PATTERN = re.compile(r"^[a-zA-Z0-9_:\-]{3,80}$")


def _secret_key() -> bytes:
    return get_settings().auth_secret_key.encode("utf-8")


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode((encoded + padding).encode("ascii"))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_hex, digest_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False

    candidate = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(candidate, expected)


def create_access_token(
    *,
    user_id: int,
    email: str,
    role: Literal["founder", "incubator"],
    ttl_hours: int | None = None,
) -> str:
    if ttl_hours is None:
        ttl_hours = get_settings().token_ttl_hours
    now = datetime.now(timezone.utc)
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=ttl_hours)).timestamp()),
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode('utf-8'))}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode('utf-8'))}"
    )
    signature = hmac.new(
        _secret_key(),
        signing_input.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def decode_access_token(token: str) -> dict:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".", 2)
        signing_input = f"{header_b64}.{payload_b64}"
        expected_sig = hmac.new(
            _secret_key(),
            signing_input.encode("ascii"),
            hashlib.sha256,
        ).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid authentication token.")
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        exp = int(payload.get("exp", 0))
        if exp < int(datetime.now(timezone.utc).timestamp()):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentication token expired.")
        return payload
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Malformed authentication token.") from exc


@dataclass(frozen=True)
class WorkspacePrincipal:
    owner_key: str
    is_authenticated: bool
    user_id: int | None = None
    email: str | None = None
    full_name: str | None = None
    role: Literal["founder", "incubator"] = "founder"
    institution: str = ""


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def sanitize_workspace_key(raw_key: str) -> str:
    cleaned = raw_key.strip() or "demo"
    if not WORKSPACE_KEY_PATTERN.match(cleaned):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Invalid X-Workspace-Key header format.",
        )
    if cleaned.startswith("user:"):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Authenticated workspace keys require a valid Bearer token.",
        )
    return cleaned


def resolve_principal(
    db: Session = Depends(get_db),
    authorization: str | None = Header(default=None),
    x_workspace_key: str = Header(default="demo", alias="X-Workspace-Key"),
) -> WorkspacePrincipal:
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Expected Bearer token.")
        payload = decode_access_token(token.strip())
        user_id = int(payload["sub"])
        user = db.scalar(select(User).where(User.id == user_id))
        if not user:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account no longer exists.")
        return WorkspacePrincipal(
            owner_key=f"user:{user.id}",
            is_authenticated=True,
            user_id=user.id,
            email=user.email,
            full_name=user.full_name,
            role="incubator" if user.role == "incubator" else "founder",
            institution=user.institution,
        )

    safe_key = sanitize_workspace_key(x_workspace_key)
    return WorkspacePrincipal(
        owner_key=safe_key,
        is_authenticated=False,
        role="founder",
    )
