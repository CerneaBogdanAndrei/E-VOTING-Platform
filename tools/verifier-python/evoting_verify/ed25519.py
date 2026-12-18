"""Verificarea strictă a semnăturilor Ed25519 (docs/SPECIFICATIE.md, §4)."""

from __future__ import annotations

import hashlib

from .encoding import is_hex
from .group import BASE, L, FormatError, Point, edwards_decode


def _small_order(p: Point) -> bool:
    return p.mul(8).is_identity_edwards()


def verify(public_key_hex: object, message: bytes, signature_hex: object) -> bool:
    """RFC 8032 cu R și A canonice, S < L, A nu de ordin mic și ecuația cu cofactor."""
    if not is_hex(public_key_hex, 32) or not is_hex(signature_hex, 64):
        return False
    pk = bytes.fromhex(public_key_hex)  # type: ignore[arg-type]
    sig = bytes.fromhex(signature_hex)  # type: ignore[arg-type]
    try:
        a = edwards_decode(pk)
        r = edwards_decode(sig[:32])
    except FormatError:
        return False
    s = int.from_bytes(sig[32:], "little")
    if s >= L:
        return False
    if _small_order(a):
        return False
    k = int.from_bytes(hashlib.sha512(sig[:32] + pk + message).digest(), "little") % L
    check = BASE.mul(s).sub(r).sub(a.mul(k))
    return check.mul(8).is_identity_edwards()


def verify_text(public_key_hex: object, message: str, signature_hex: object) -> bool:
    return verify(public_key_hex, message.encode("utf-8"), signature_hex)


def is_credential_pubkey(value: object) -> bool:
    """Cheie de credential acceptată la înregistrare: canonică, nu de ordin mic și fără componentă de torsiune."""
    if not is_hex(value, 32):
        return False
    try:
        p = edwards_decode(bytes.fromhex(value))  # type: ignore[arg-type]
    except FormatError:
        return False
    return not _small_order(p) and p.mul(L).is_identity_edwards()
