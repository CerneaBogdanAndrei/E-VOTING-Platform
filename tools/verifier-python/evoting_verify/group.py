"""Curba Edwards25519 și grupul ristretto255 (RFC 9496), scrise de la zero după docs/SPECIFICATIE.md, anexa A.

Doar pentru verificare: calculele nu sunt în timp constant (verificatorul lucrează numai cu date publice).
"""

from __future__ import annotations

P = 2**255 - 19
Q = 2**252 + 27742317777372353535851937790883648493
L = Q  # ordinul subgrupului Ed25519 e același număr

D = 37095705934669439343138083508754565189542113879843219016388785533085940283555
D2 = 2 * D % P
SQRT_M1 = 19681161376707505956807079304988542015446066515923890162744021073123829784752
INVSQRT_A_MINUS_D = 54469307008909316920995813868745141605393597292927456921205312896311721017578

BASE_X = 15112221349535400772501151409588531511454012693041857206046113283949847762202
BASE_Y = 46316835694926478169428394003475163141307993866256225615783033603165251855960


class FormatError(ValueError):
    """Date care nu au forma cerută de protocol (hex greșit, punct nevalid, scalar în afara intervalului)."""


def is_negative(x: int) -> int:
    return (x % P) & 1


def fabs(x: int) -> int:
    x %= P
    return (P - x) % P if x & 1 else x


def sqrt_ratio_m1(u: int, v: int) -> tuple[bool, int]:
    u %= P
    v %= P
    v3 = v * v % P * v % P
    v7 = v3 * v3 % P * v % P
    r = u * v3 % P * pow(u * v7 % P, (P - 5) // 8, P) % P
    check = v * r % P * r % P
    correct = check == u
    flipped = check == (-u) % P
    flipped_i = check == (-u * SQRT_M1) % P
    if flipped or flipped_i:
        r = r * SQRT_M1 % P
    return correct or flipped, fabs(r)


class Point:
    """Un punct pe Edwards25519 în coordonate extinse (X : Y : Z : T)."""

    __slots__ = ("x", "y", "z", "t")

    def __init__(self, x: int, y: int, z: int, t: int):
        self.x = x % P
        self.y = y % P
        self.z = z % P
        self.t = t % P

    @staticmethod
    def identity() -> "Point":
        return Point(0, 1, 1, 0)

    def add(self, other: "Point") -> "Point":
        a = (self.y - self.x) * (other.y - other.x) % P
        b = (self.y + self.x) * (other.y + other.x) % P
        c = self.t * D2 % P * other.t % P
        d = self.z * 2 * other.z % P
        e = b - a
        f = d - c
        g = d + c
        h = b + a
        return Point(e * f, g * h, f * g, e * h)

    def double(self) -> "Point":
        a = self.x * self.x % P
        b = self.y * self.y % P
        c = 2 * self.z * self.z % P
        d = -a
        e = ((self.x + self.y) * (self.x + self.y) - a - b) % P
        g = d + b
        f = g - c
        h = d - b
        return Point(e * f, g * h, f * g, e * h)

    def neg(self) -> "Point":
        return Point(-self.x, self.y, self.z, -self.t)

    def sub(self, other: "Point") -> "Point":
        return self.add(other.neg())

    def mul(self, k: int) -> "Point":
        """k·P pentru orice întreg k ≥ 0 (fereastră fixă de 4 biți)."""
        if k < 0:
            return self.neg().mul(-k)
        table = [Point.identity(), self]
        for _ in range(14):
            table.append(table[-1].add(self))
        acc = Point.identity()
        for shift in range((max(k.bit_length(), 1) + 3) // 4 * 4 - 4, -1, -4):
            acc = acc.double().double().double().double()
            digit = (k >> shift) & 15
            if digit:
                acc = acc.add(table[digit])
        return acc

    def is_identity_edwards(self) -> bool:
        """Identitatea curbei (nu a grupului ristretto): X = 0 și Y = Z."""
        return self.x == 0 and self.y == self.z

    def equals_edwards(self, other: "Point") -> bool:
        return self.x * other.z % P == other.x * self.z % P and self.y * other.z % P == other.y * self.z % P

    def equals_ristretto(self, other: "Point") -> bool:
        return self.x * other.y % P == self.y * other.x % P or self.y * other.y % P == self.x * other.x % P

    def is_identity_ristretto(self) -> bool:
        return self.equals_ristretto(Point.identity())


BASE = Point(BASE_X, BASE_Y, 1, BASE_X * BASE_Y)


# ───────────── ristretto255 ─────────────


def ristretto_decode(data: bytes) -> Point:
    if len(data) != 32:
        raise FormatError("se așteaptă 32 de octeți")
    s = int.from_bytes(data, "little")
    if s >= P or is_negative(s):
        raise FormatError("nu este un element ristretto255 valid (s necanonic sau negativ)")
    ss = s * s % P
    u1 = (1 - ss) % P
    u2 = (1 + ss) % P
    u2_sqr = u2 * u2 % P
    v = (-(D * u1 % P * u1) - u2_sqr) % P
    was_square, invsqrt = sqrt_ratio_m1(1, v * u2_sqr)
    den_x = invsqrt * u2 % P
    den_y = invsqrt * den_x % P * v % P
    x = fabs(2 * s * den_x)
    y = u1 * den_y % P
    t = x * y % P
    if not was_square or is_negative(t) or y == 0:
        raise FormatError("nu este un element ristretto255 valid")
    return Point(x, y, 1, t)


def ristretto_encode(p: Point) -> bytes:
    x0, y0, z0, t0 = p.x, p.y, p.z, p.t
    u1 = (z0 + y0) * (z0 - y0) % P
    u2 = x0 * y0 % P
    _, invsqrt = sqrt_ratio_m1(1, u1 * u2 % P * u2)
    den1 = invsqrt * u1 % P
    den2 = invsqrt * u2 % P
    z_inv = den1 * den2 % P * t0 % P
    if is_negative(t0 * z_inv):
        x, y = y0 * SQRT_M1 % P, x0 * SQRT_M1 % P
        den_inv = den1 * INVSQRT_A_MINUS_D % P
    else:
        x, y = x0, y0
        den_inv = den2
    if is_negative(x * z_inv):
        y = (-y) % P
    s = fabs(den_inv * (z0 - y))
    return s.to_bytes(32, "little")


# ───────────── Ed25519: decodarea strictă a punctelor (RFC 8032 §5.1.3) ─────────────


def edwards_decode(data: bytes) -> Point:
    if len(data) != 32:
        raise FormatError("se așteaptă 32 de octeți")
    sign = data[31] >> 7
    y = int.from_bytes(data, "little") & ((1 << 255) - 1)
    if y >= P:
        raise FormatError("codificare necanonică (y ≥ p)")
    u = (y * y - 1) % P
    v = (D * y * y + 1) % P
    x = u * pow(v, 3, P) % P * pow(u * pow(v, 7, P) % P, (P - 5) // 8, P) % P
    vx2 = v * x % P * x % P
    if vx2 == u:
        pass
    elif vx2 == (-u) % P:
        x = x * SQRT_M1 % P
    else:
        raise FormatError("punctul nu e pe curbă")
    if x == 0 and sign == 1:
        raise FormatError("x = 0 cu bitul de semn 1")
    if (x & 1) != sign:
        x = P - x
    return Point(x, y, 1, x * y)


def edwards_encode(p: Point) -> bytes:
    zinv = pow(p.z, P - 2, P)
    x = p.x * zinv % P
    y = p.y * zinv % P
    return (y | ((x & 1) << 255)).to_bytes(32, "little")
