"""Codificările din docs/SPECIFICATIE.md, §2–§3: hex, scalari, puncte, JSON canonic, LP, hashToScalar."""

from __future__ import annotations

import hashlib
import hmac as _hmac
import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from .group import BASE, Q, FormatError, Point, ristretto_decode, ristretto_encode

_HEX = re.compile(r"^[0-9a-f]*$")
_MS = timedelta(milliseconds=1)

# valoarea „undefined” din JavaScript, pentru câmpurile lipsă (diferită de null)
MISSING = object()


def is_hex(value: Any, nbytes: int | None = None) -> bool:
    if not isinstance(value, str) or len(value) % 2 or not _HEX.match(value):
        return False
    return nbytes is None or len(value) == nbytes * 2


# ───────────── scalari și puncte ─────────────


def scalar_to_hex(s: int) -> str:
    return (s % Q).to_bytes(32, "little").hex()


def scalar_from_hex(value: Any, what: str = "scalar") -> int:
    if not is_hex(value, 32):
        raise FormatError(f"{what}: se așteaptă 64 de caractere hex")
    n = int.from_bytes(bytes.fromhex(value), "little")
    if n >= Q:
        raise FormatError(f"{what}: valoare în afara intervalului [0, q)")
    return n


def point_from_hex(value: Any, what: str = "punct") -> Point:
    if not is_hex(value, 32):
        raise FormatError(f"{what}: se așteaptă 64 de caractere hex")
    try:
        return ristretto_decode(bytes.fromhex(value))
    except FormatError:
        raise FormatError(f"{what}: nu este un element ristretto255 valid") from None


def point_to_hex(p: Point) -> str:
    return ristretto_encode(p).hex()


G = BASE
G_HEX = point_to_hex(G)
IDENTITY = Point.identity()


def small(m: int) -> Point:
    """m·G pentru un întreg mic (voturile și totalurile)."""
    return IDENTITY if m == 0 else G.mul(m % Q)


# ───────────── texte ca în JavaScript ─────────────


def js_len(s: str) -> int:
    """Lungimea JavaScript a unui text: numărul de unități UTF-16."""
    return len(s.encode("utf-16-le", "surrogatepass")) // 2


def js_number(v: int | float) -> str:
    if isinstance(v, bool):
        raise TypeError("nu e număr")
    if isinstance(v, int):
        return str(v)
    if not math.isfinite(v):
        raise FormatError("canonicalJson: număr nefinit")
    if v.is_integer() and abs(v) < 1e21:
        return str(int(v))
    text = repr(v)
    if "e" in text:
        mantissa, exp = text.split("e")
        sign = "-" if exp.startswith("-") else "+"
        text = f"{mantissa.removesuffix('.0')}e{sign}{exp.lstrip('+-').lstrip('0') or '0'}"
    return text


def js_str(v: Any) -> str:
    """String(v) din JavaScript, pentru texte construite din date (mesaje, chei)."""
    if v is MISSING:
        return "undefined"
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, (int, float)):
        return js_number(v)
    if isinstance(v, str):
        return v
    if isinstance(v, list):
        return ",".join("" if x is None else js_str(x) for x in v)
    return "[object Object]"


def js_truthy(v: Any) -> bool:
    if v is None or v is MISSING or v is False:
        return False
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v != 0 and not (isinstance(v, float) and math.isnan(v))
    if isinstance(v, str):
        return v != ""
    return True  # listele și obiectele, chiar goale, sunt „adevărate” în JavaScript


def js_is_integer(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and float(v).is_integer()


def same_number(a: Any, b: Any) -> bool:
    """a === b pentru numere (fără True == 1 din Python)."""
    return isinstance(a, (int, float)) and not isinstance(a, bool) and isinstance(b, (int, float)) and not isinstance(b, bool) and a == b


def get(obj: Any, key: str, default: Any = MISSING) -> Any:
    """obj?.key: lipsa (sau un obiect care nu e dicționar) dă MISSING."""
    if isinstance(obj, dict) and key in obj:
        return obj[key]
    return default


def nullish(v: Any) -> bool:
    return v is None or v is MISSING


def coalesce(v: Any, default: Any) -> Any:
    """v ?? default."""
    return default if nullish(v) else v


# ───────────── JSON canonic, LP, hash-uri ─────────────

_SHORT = {"\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", '"': '\\"', "\\": "\\\\"}


def _json_string(s: str) -> str:
    out = ['"']
    for ch in s:
        code = ord(ch)
        if ch in _SHORT:
            out.append(_SHORT[ch])
        elif code < 0x20 or 0xD800 <= code <= 0xDFFF:
            out.append(f"\\u{code:04x}")
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def _utf16_key(s: str) -> bytes:
    return s.encode("utf-16-be", "surrogatepass")


def canonical_json(v: Any) -> str:
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, (int, float)):
        return js_number(v)
    if isinstance(v, str):
        return _json_string(v)
    if isinstance(v, (list, tuple)):
        return "[" + ",".join(canonical_json(x) for x in v) + "]"
    if isinstance(v, dict):
        items = sorted(((k, x) for k, x in v.items() if x is not MISSING), key=lambda kv: _utf16_key(kv[0]))
        return "{" + ",".join(f"{_json_string(k)}:{canonical_json(x)}" for k, x in items) + "}"
    raise FormatError(f"canonicalJson: tip nesuportat ({type(v).__name__})")


def utf8(s: Any) -> bytes:
    if not isinstance(s, str):
        raise FormatError(f"se așteaptă un text, nu {type(s).__name__ if s is not MISSING else 'nimic'}")
    return s.encode("utf-8")


def sha256_hex(data: bytes | str) -> str:
    return hashlib.sha256(utf8(data) if isinstance(data, str) else data).hexdigest()


def hash_object(v: Any) -> str:
    return sha256_hex(canonical_json(v))


def length_prefixed(parts: list[str]) -> bytes:
    out = bytearray()
    for p in parts:
        b = utf8(p)
        out += len(b).to_bytes(4, "big") + b
    return bytes(out)


def hash_parts(parts: list[str]) -> str:
    return hashlib.sha256(length_prefixed(parts)).hexdigest()


def hash_to_scalar(domain: str, parts: list[str]) -> int:
    pieces = []
    for p in [domain, *parts]:
        if not isinstance(p, str):
            raise FormatError("hashToScalar: o parte nu e text")
        pieces.append(f"{js_len(p)}:{p}")
    return int.from_bytes(hashlib.sha512("|".join(pieces).encode("utf-8")).digest(), "little") % Q


def hmac_sha256_hex(key_hex: str, message: bytes) -> str:
    return _hmac.new(bytes.fromhex(key_hex), message, hashlib.sha256).hexdigest()


# ───────────── date ─────────────


def parse_date_ms(v: Any) -> int | None:
    """Momentul unei date ISO 8601, în milisecunde de la 1970 (None dacă nu se poate citi)."""
    if not isinstance(v, str) or not v:
        return None
    try:
        d = datetime.fromisoformat(v)
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)
    return (d - epoch) // _MS


def datetime_ms(d: datetime) -> int:
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return (d - datetime(1970, 1, 1, tzinfo=timezone.utc)) // _MS
