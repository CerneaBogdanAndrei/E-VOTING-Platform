"""Protocolul, după docs/SPECIFICATIE.md: dovezile (§6), buletinul (§7), registrul (§8), trustees (§9–§10),
numărarea (§11), mesajele semnate (§12), jurnalul (§13), declarația mărcii de timp (§14) și auditul Benaloh (§17)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from . import ed25519
from .encoding import (
    G,
    G_HEX,
    IDENTITY,
    MISSING,
    coalesce,
    get,
    hash_object,
    hash_parts,
    hash_to_scalar,
    hmac_sha256_hex,
    is_hex,
    js_is_integer,
    js_str,
    js_truthy,
    length_prefixed,
    parse_date_ms,
    point_from_hex,
    point_to_hex,
    scalar_from_hex,
    small,
)
from .group import Q, FormatError, Point

DOMAIN_TRUSTEE_KEY = "evoting/v1/trustee-key"
DOMAIN_ZERO_ONE = "evoting/v1/ballot-01"
DOMAIN_SUM = "evoting/v1/ballot-sum"
DOMAIN_DECRYPTION = "evoting/v1/partial-decryption"
DOMAIN_DKG_SHARE = "evoting/v1/dkg-share"
DOMAIN_DKG_COMPLAINT = "evoting/v1/dkg-complaint"
DOMAIN_KEY_COMMITMENT = "evoting/v2/trustee-key-commitment"
DOMAIN_AUDIT = "evoting/v2/audit"
DOMAIN_AUDIT_GENESIS = "evoting/v2/audit-genesis"
DOMAIN_BOARD_TIMESTAMP = "evoting/v2/board-timestamp"
DOMAIN_CNP = "evoting/v2/cnp-pseudonym"


@dataclass
class Check:
    ok: bool
    reason: str = ""
    candidate: int | None = None


OK = Check(True)


def _proof_scalar(proof: Any, key: str) -> int:
    return scalar_from_hex(get(proof, key), f"dovadă.{key}")


# ───────────── §6 dovezile ─────────────


def verify_schnorr(domain: str, context: list[str], y: Point, proof: Any) -> bool:
    c = _proof_scalar(proof, "c")
    s = _proof_scalar(proof, "s")
    t = G.mul(s).sub(y.mul(c))
    return hash_to_scalar(domain, [*context, G_HEX, point_to_hex(y), point_to_hex(t)]) == c


def verify_equal_logs(domain: str, context: list[str], h: Point, u: Point, v: Point, proof: Any) -> bool:
    c = _proof_scalar(proof, "c")
    s = _proof_scalar(proof, "s")
    t1 = G.mul(s).sub(u.mul(c))
    t2 = h.mul(s).sub(v.mul(c))
    parts = [G_HEX, point_to_hex(h), point_to_hex(u), point_to_hex(v), point_to_hex(t1), point_to_hex(t2)]
    return hash_to_scalar(domain, [*context, *parts]) == c


def verify_zero_one(context: list[str], y: Point, a: Point, b: Point, proof: Any) -> bool:
    c0 = _proof_scalar(proof, "c0")
    c1 = _proof_scalar(proof, "c1")
    s0 = _proof_scalar(proof, "s0")
    s1 = _proof_scalar(proof, "s1")
    b1 = b.sub(G)
    t10 = G.mul(s0).sub(a.mul(c0))
    t20 = y.mul(s0).sub(b.mul(c0))
    t11 = G.mul(s1).sub(a.mul(c1))
    t21 = y.mul(s1).sub(b1.mul(c1))
    parts = [point_to_hex(x) for x in (y, a, b, t10, t20, t11, t21)]
    return (c0 + c1) % Q == hash_to_scalar(DOMAIN_ZERO_ONE, [*context, *parts])


# ───────────── §5 ElGamal ─────────────


def decode_ciphertext(ct: Any, what: str = "criptotext") -> tuple[Point, Point]:
    if not isinstance(ct, dict):
        raise FormatError(f"{what}: lipsește")
    return point_from_hex(get(ct, "a"), f"{what}.A"), point_from_hex(get(ct, "b"), f"{what}.B")


def encode_ciphertext(a: Point, b: Point) -> dict[str, str]:
    return {"a": point_to_hex(a), "b": point_to_hex(b)}


def encrypt(y: Point, m: int, r: int) -> dict[str, str]:
    return encode_ciphertext(G.mul(r), small(m).add(y.mul(r)))


# ───────────── §7 scrutinul și buletinul ─────────────


@dataclass
class ElectionParams:
    election_id: str
    public_key: str
    candidate_count: int
    contests: list[int] | None = None


def contest_layout(params: ElectionParams) -> list[int]:
    sizes = params.contests if params.contests else [params.candidate_count]
    if not all(isinstance(k, int) and k >= 1 for k in sizes) or sum(sizes) != params.candidate_count:
        raise FormatError(f"Împărțirea pe scrutine ({' + '.join(map(str, sizes))}) nu acoperă cele {params.candidate_count} opțiuni")
    return sizes


def contest_ranges(params: ElectionParams) -> list[tuple[int, int]]:
    ranges = []
    start = 0
    for k in contest_layout(params):
        ranges.append((start, start + k))
        start += k
    return ranges


def ballot_context(params: ElectionParams, credential: Any) -> list[str]:
    sizes = contest_layout(params)
    base = [params.election_id, params.public_key, str(params.candidate_count), credential]
    return [*base, "contests:" + ",".join(map(str, sizes))] if len(sizes) > 1 else base


def entry_to_ballot(election_id: str, entry: Any) -> dict[str, Any]:
    """Buletinul dintr-o intrare de pe registru; câmpurile lipsă rămân lipsă (se omit din JSON-ul canonic)."""
    if not isinstance(entry, dict):
        raise FormatError("intrarea nu e un obiect")
    return {
        "electionId": election_id,
        "credentialPubkey": get(entry, "credentialPubkey"),
        "ciphertexts": get(entry, "ciphertexts"),
        "proofs": get(entry, "proofs"),
        "signature": get(entry, "signature"),
    }


def ballot_digest(ballot: dict[str, Any]) -> str:
    return hash_object({k: ballot.get(k, MISSING) for k in ("electionId", "credentialPubkey", "ciphertexts", "proofs")})


def ballot_signature_message(digest: str) -> str:
    return f"evoting/v1/ballot|{digest}"


def ballot_hash(ballot: dict[str, Any]) -> str:
    return hash_object({k: ballot.get(k, MISSING) for k in ("electionId", "credentialPubkey", "ciphertexts", "proofs", "signature")})


def verify_ballot_signature(ballot: dict[str, Any]) -> bool:
    return ed25519.verify_text(ballot.get("credentialPubkey"), ballot_signature_message(ballot_digest(ballot)), ballot.get("signature"))


def _check_shape(params: ElectionParams, ballot: Any) -> Check:
    if not isinstance(ballot, dict):
        return Check(False, "Buletinul lipsește")
    if ballot.get("electionId") != params.election_id:
        return Check(False, "Buletinul aparține altui scrutin")
    n = params.candidate_count
    cts = ballot.get("ciphertexts")
    if not isinstance(cts, list) or len(cts) != n:
        return Check(False, f"Se așteaptă {n} criptotexte")
    proofs = ballot.get("proofs")
    choices = get(proofs, "choices")
    if not js_truthy(proofs) or not isinstance(choices, list) or len(choices) != n:
        return Check(False, "Dovezile sunt incomplete")
    try:
        contests = len(contest_layout(params))
    except FormatError as err:
        return Check(False, str(err))
    s = get(proofs, "sum")
    sums = get(proofs, "sums")
    if contests == 1:
        ok = js_truthy(s) and sums is MISSING
    else:
        ok = not js_truthy(s) and isinstance(sums, list) and len(sums) == contests
    if not ok:
        return Check(
            False, "Dovezile sunt incomplete" if contests == 1 else f"Se așteaptă câte o dovadă a sumei pentru fiecare din cele {contests} scrutine"
        )
    return OK


def verify_ballot_proofs(params: ElectionParams, ballot: Any) -> Check:
    try:
        shape = _check_shape(params, ballot)
        if not shape.ok:
            return shape
        n = params.candidate_count
        y = point_from_hex(params.public_key, "cheia publică")
        context = ballot_context(params, ballot.get("credentialPubkey"))
        points = [decode_ciphertext(ct, f"criptotextul {j + 1}") for j, ct in enumerate(ballot["ciphertexts"])]
        choices = ballot["proofs"]["choices"]
        for j in range(n):
            a, b = points[j]
            if not verify_zero_one([*context, str(j)], y, a, b, choices[j]):
                return Check(False, f"Dovada „0 sau 1” pică la candidatul de pe poziția {j + 1}", j)
        ranges = contest_ranges(params)
        if len(ranges) == 1:
            sa, sb = _sum_points(points)
            if not verify_equal_logs(DOMAIN_SUM, context, y, sa, sb.sub(G), ballot["proofs"]["sum"]):
                return Check(False, "Dovada că suma voturilor e 1 pică")
        else:
            for k, (lo, hi) in enumerate(ranges):
                sa, sb = _sum_points(points[lo:hi])
                if not verify_equal_logs(DOMAIN_SUM, [*context, f"contest:{k}"], y, sa, sb.sub(G), ballot["proofs"]["sums"][k]):
                    return Check(False, f"Dovada că suma voturilor e 1 pică în scrutinul {k + 1} de pe buletin")
        return OK
    except Exception as err:  # date malformate: motivul, nu o excepție
        return Check(False, str(err))


def _sum_points(points: list[tuple[Point, Point]]) -> tuple[Point, Point]:
    a = IDENTITY
    b = IDENTITY
    for pa, pb in points:
        a = a.add(pa)
        b = b.add(pb)
    return a, b


# ───────────── §8 registrul ─────────────


def genesis_hash(election_id: str) -> str:
    return hash_object({"v": 1, "kind": "genesis", "electionId": election_id, "prev": "0" * 64})


def entry_hash(election_id: str, seq: Any, prev_hash: Any, b_hash: Any, received_at: Any) -> str:
    return hash_object({"v": 1, "electionId": election_id, "seq": seq, "prevHash": prev_hash, "ballotHash": b_hash, "receivedAt": received_at})


def counted_entries(entries: list[Any], last_vote_counts: bool) -> list[Any]:
    if not last_vote_counts:
        return list(entries)
    last: dict[Any, int] = {}
    keys = [_hashable(get(e, "credentialPubkey")) for e in entries]
    for k, key in enumerate(keys):
        last[key] = k
    return [e for k, e in enumerate(entries) if last[keys[k]] == k]


def _hashable(v: Any) -> Any:
    try:
        hash(v)
        return v
    except TypeError:
        return object()


def board_timestamp_statement(election_id: str, seq: Any, head: Any) -> bytes:
    return length_prefixed([DOMAIN_BOARD_TIMESTAMP, election_id, js_str(seq), head])


# ───────────── §9–§10 trustees ─────────────


def verify_trustee_key(election_id: str, trustee_id: Any, share: Any, proof: Any) -> bool:
    try:
        y = point_from_hex(share, "Yᵢ")
        if y.is_identity_ristretto():
            return False
        return verify_schnorr(DOMAIN_TRUSTEE_KEY, [election_id, trustee_id], y, proof)
    except Exception:
        return False


def key_commitment(election_id: str, trustee_id: Any, share: Any, proof: Any) -> str:
    return hash_parts([DOMAIN_KEY_COMMITMENT, election_id, trustee_id, share, coalesce(get(proof, "c"), ""), coalesce(get(proof, "s"), "")])


def matches_commitment(election_id: str, trustee_id: Any, share: Any, proof: Any, commitment: Any) -> bool:
    return isinstance(commitment, str) and key_commitment(election_id, trustee_id, share, proof) == commitment.lower()


def combine_public_keys(shares: list[Any]) -> str:
    acc = IDENTITY
    for i, s in enumerate(shares):
        acc = acc.add(point_from_hex(s, f"Y{i + 1}"))
    return point_to_hex(acc)


@dataclass
class Participant:
    trustee_id: Any
    index: int
    public_key_share: Any


def commitment_at(commitments: list[Point], z: int) -> Point:
    acc = IDENTITY
    power = 1
    for c in commitments:
        acc = acc.add(c.mul(power))
        power = power * z % Q
    return acc


def check_dealing(dealing: Any, threshold: int, dealer: Participant, participants: list[Participant]) -> str | None:
    try:
        if not isinstance(dealing, dict) or dealing.get("trusteeId") != dealer.trustee_id:
            return "Împărțirea aparține altui trustee"
        commitments = dealing.get("commitments")
        if not isinstance(commitments, list) or len(commitments) != threshold:
            return f"Se așteaptă {threshold} angajamente (pragul)"
        points = [point_from_hex(c, f"C{k}") for k, c in enumerate(commitments)]
        if not points[0].equals_ristretto(point_from_hex(dealer.public_key_share, "Yᵢ")):
            return "Primul angajament trebuie să fie chiar cheia publică Yᵢ a trustee-ului"
        shares = dealing.get("shares")
        if not isinstance(shares, list) or len(shares) != len(participants):
            return f"Se așteaptă câte o parte pentru fiecare din cei {len(participants)} trustees"
        to = {_hashable(get(s, "to")) for s in shares}
        if len(to) != len(participants) or not all(p.trustee_id in to for p in participants):
            return "Părțile nu corespund exact trustees scrutinului"
        for s in shares:
            scalar_from_hex(get(s, "value"), f"partea pentru {js_str(get(s, 'to'))}")
        return None
    except Exception as err:
        return str(err)


def share_mask(election_id: str, sender: Any, recipient: Any, shared_key: Point) -> int:
    return hash_to_scalar(DOMAIN_DKG_SHARE, [election_id, sender, recipient, point_to_hex(shared_key)])


def open_with_key(election_id: str, dealing: dict[str, Any], recipient: Participant, shared_key: Point) -> Check:
    enc = next((s for s in dealing["shares"] if get(s, "to") == recipient.trustee_id), None)
    if enc is None:
        return Check(False, "Lipsește partea pentru acest trustee")
    value = (scalar_from_hex(enc["value"], "partea criptată") - share_mask(election_id, dealing["trusteeId"], recipient.trustee_id, shared_key)) % Q
    commitments = [point_from_hex(c, f"C{k}") for k, c in enumerate(dealing["commitments"])]
    expected = commitment_at(commitments, recipient.index)
    actual = G.mul(value) if value else IDENTITY
    if not actual.equals_ristretto(expected):
        return Check(False, f"Partea primită de la {js_str(dealing['trusteeId'])} nu corespunde angajamentelor lui")
    return Check(True, str(value))


def check_complaint(election_id: str, complainer: Participant, dealer: Participant, dealing: dict[str, Any], complaint: dict[str, Any]) -> bool:
    """True dacă dovada cheii comune trece și partea chiar nu corespunde angajamentelor (contestație întemeiată)."""
    try:
        if complaint.get("against") != dealer.trustee_id:
            return False
        yi = point_from_hex(dealer.public_key_share, "Yᵢ")
        yj = point_from_hex(complainer.public_key_share, "Yⱼ")
        shared = point_from_hex(complaint.get("sharedKey"), "cheia comună")
        context = [election_id, complainer.trustee_id, dealer.trustee_id]
        if not verify_equal_logs(DOMAIN_DKG_COMPLAINT, context, yi, yj, shared, complaint.get("proof")):
            return False
        return not open_with_key(election_id, dealing, complainer, shared).ok
    except Exception:
        return False


def verification_key(dealings: list[dict[str, Any]], index: int) -> str:
    acc = IDENTITY
    for d in dealings:
        acc = acc.add(commitment_at([point_from_hex(c, f"C{k}") for k, c in enumerate(d["commitments"])], index))
    return point_to_hex(acc)


def lagrange_coefficients(indices: list[int]) -> list[int]:
    if len(set(indices)) != len(indices) or not all(isinstance(i, int) and i >= 1 for i in indices):
        raise FormatError("Indicii trebuie să fie distincți și ≥ 1")
    out = []
    for j in indices:
        num = 1
        den = 1
        for m in indices:
            if m == j:
                continue
            num = num * m % Q
            den = den * (m - j) % Q
        out.append(num * pow(den, Q - 2, Q) % Q)
    return out


# ───────────── §11 numărarea ─────────────


def compute_aggregate(candidate_count: int, ballots: list[Any]) -> list[dict[str, str]]:
    columns: list[list[tuple[Point, Point]]] = [[] for _ in range(candidate_count)]
    for k, b in enumerate(ballots):
        cts = get(b, "ciphertexts")
        if not isinstance(cts, list):
            raise FormatError(f"Buletinul {k + 1} nu are criptotexte")
        if len(cts) != candidate_count:
            raise FormatError(f"Buletinul {k + 1} are {len(cts)} criptotexte")
        for j, ct in enumerate(cts):
            columns[j].append(decode_ciphertext(ct, f"buletinul {k + 1}, criptotextul {j + 1}"))
    return [encode_ciphertext(*_sum_points(col)) for col in columns]


def baby_step_giant_step(target: Point, maximum: int) -> int | None:
    """t ∈ [0, maximum] cu tG = target, sau None."""
    if maximum < 0:
        return None
    m = math.isqrt(maximum + 1)
    if m * m < maximum + 1:
        m += 1
    m = max(1, m)
    baby: dict[str, int] = {}
    p = IDENTITY
    for j in range(m):
        baby.setdefault(point_to_hex(p), j)
        p = p.add(G)
    giant = p.neg()
    q = target
    for i in range(m + 1):
        j = baby.get(point_to_hex(q))
        if j is not None:
            t = i * m + j
            return t if t <= maximum else None
        q = q.add(giant)
    return None


def verify_partial_decryption(election_id: str, public_key_share: Any, aggregate: list[Any], partial: Any) -> Check:
    try:
        n = len(aggregate)
        shares = get(partial, "shares")
        proofs = get(partial, "proofs")
        if not isinstance(shares, list) or len(shares) != n or not isinstance(proofs, list) or len(proofs) != n:
            return Check(False, f"Se așteaptă {n} decriptări parțiale și {n} dovezi")
        y = point_from_hex(public_key_share, "Yᵢ")
        for j in range(n):
            a, _ = decode_ciphertext(aggregate[j], f"agregatul {j + 1}")
            d = point_from_hex(shares[j], f"D{j + 1}")
            if not verify_equal_logs(DOMAIN_DECRYPTION, [election_id, partial["trusteeId"], str(j)], a, y, d, proofs[j]):
                return Check(False, f"Dovada decriptării parțiale pică la candidatul de pe poziția {j + 1}", j)
        return OK
    except Exception as err:
        return Check(False, str(err))


def combine_partial_decryptions(aggregate: list[Any], partials: list[Any], max_votes: int, coefficients: list[int] | None = None) -> list[int]:
    totals = []
    for j, ct in enumerate(aggregate):
        _, b = decode_ciphertext(ct, f"agregatul {j + 1}")
        acc = IDENTITY
        for i, p in enumerate(partials):
            d = point_from_hex(p["shares"][j], f"D{j + 1}")
            acc = acc.add(d.mul(coefficients[i]) if coefficients is not None else d)
        t = baby_step_giant_step(b.sub(acc), max_votes)
        if t is None:
            raise FormatError(f"Totalul candidatului de pe poziția {j + 1} nu e în intervalul [0, {max_votes}]")
        totals.append(t)
    return totals


# ───────────── §12 mesajele semnate, pseudonimul CNP ─────────────


def registration_message(election_id: str, credential: Any) -> str:
    return f"evoting/v1/registration|{election_id}|{js_str(credential)}"


def verify_registration(registrar: Any, election_id: str, credential: Any, signature: Any) -> bool:
    return ed25519.verify_text(registrar, registration_message(election_id, credential), signature)


def auth_message(election_id: str, credential: str, nonce: str) -> str:
    return f"evoting/v1/auth|{election_id}|{credential}|{nonce}"


def cnp_pseudonym(key_hex: str, election_id: str, cnp: str) -> str:
    return hmac_sha256_hex(key_hex, length_prefixed([DOMAIN_CNP, election_id, cnp]))


def cnp_hmac(key_hex: str, cnp: str) -> str:
    return hmac_sha256_hex(key_hex, cnp.encode("utf-8"))


# ───────────── §13 jurnalul ─────────────


def audit_genesis(election_id: str | None) -> str:
    return hash_parts([DOMAIN_AUDIT_GENESIS, election_id or ""])


def audit_entry_hash(election_id: str | None, e: dict[str, Any]) -> str:
    return hash_parts(
        [DOMAIN_AUDIT, election_id or "", js_str(get(e, "seq")), get(e, "prevHash"), e["actor"], e["action"], e["payload"], get(e, "createdAt")]
    )


def check_audit_chain(election_id: str, entries: list[Any]) -> list[tuple[str, str]]:
    problems: list[tuple[str, str]] = []
    prev: Any = audit_genesis(election_id)
    prev_time = float("-inf")
    for k, e in enumerate(entries):
        where = f"intrarea #{js_str(coalesce(get(e, 'seq'), k + 1))} din jurnal"
        try:
            if not isinstance(e, dict):
                raise FormatError("intrarea nu e un obiect")
            seq = get(e, "seq")
            if not (js_is_integer(seq) and seq == k + 1):
                problems.append((where, f"Poziție așteptată {k + 1}, găsită {js_str(seq)}: lipsesc intrări sau ordinea a fost schimbată"))
            if get(e, "prevHash") != prev:
                problems.append((where, "Hash-ul anterior nu corespunde intrării dinainte"))
            if not all(isinstance(get(e, f), str) for f in ("payload", "actor", "action")):
                problems.append((where, "Intrarea nu are forma așteptată"))
            elif not is_hex(get(e, "hash"), 32) or audit_entry_hash(election_id, e) != e["hash"]:
                problems.append((where, "Hash-ul recalculat nu corespunde celui publicat: intrarea a fost modificată"))
            t = parse_date_ms(get(e, "createdAt"))
            if t is None:
                problems.append((where, "Ora nu e validă"))
            elif t < prev_time:
                problems.append((where, "Ora e mai veche decât a intrării anterioare"))
            else:
                prev_time = t
        except Exception as err:
            problems.append((where, f"Intrare malformată: {err}"))
        prev = get(e, "hash")
    return problems


# ───────────── §17 auditul Benaloh ─────────────


def audit_ballot(params: ElectionParams, ciphertexts: Any, secrets: Any) -> tuple[bool, str, list[int] | None, bool]:
    """(trece, motivul, opțiunile declarate, datele sunt malformate)."""

    def malformed(reason: str) -> tuple[bool, str, None, bool]:
        return False, f"Datele de audit sunt incomplete: {reason}", None, True

    n = params.candidate_count
    if not isinstance(ciphertexts, list):
        return malformed("lipsesc criptotextele")
    randomness = get(secrets, "randomness")
    if not isinstance(secrets, dict) or not isinstance(randomness, list):
        return malformed("lipsesc numerele aleatoare r")
    try:
        ranges = contest_ranges(params)
    except FormatError as err:
        return malformed(str(err))
    picks = get(secrets, "choices") if len(ranges) > 1 else [get(secrets, "choice")]
    if not isinstance(picks, list) or len(picks) != len(ranges):
        return malformed(f"se așteaptă câte o opțiune declarată pentru fiecare din cele {len(ranges)} scrutine")
    if not all(js_is_integer(p) and lo <= p < hi for p, (lo, hi) in zip(picks, ranges)):
        return malformed("opțiunea declarată nu e o poziție din listă")
    if len(ciphertexts) != n or len(randomness) != n:
        return malformed(f"se așteaptă câte {n} criptotexte și {n} valori r (câte una per opțiune)")
    rs = []
    for j in range(n):
        ct = ciphertexts[j]
        if not isinstance(ct, dict) or not isinstance(ct.get("a"), str) or not isinstance(ct.get("b"), str):
            return malformed(f"criptotextul {j + 1} nu are forma (A, B)")
        try:
            rs.append(scalar_from_hex(randomness[j], f"r{j + 1}"))
        except FormatError as err:
            return malformed(str(err))
    chosen = [int(p) for p in picks]
    try:
        y = point_from_hex(params.public_key, "cheia publică")
        for j in range(n):
            expected = encrypt(y, 1 if j in chosen else 0, rs[j])
            if expected["a"] != ciphertexts[j]["a"] or expected["b"] != ciphertexts[j]["b"]:
                return False, f"Criptotextul {j + 1} nu corespunde opțiunii declarate", None, False
        return True, "", chosen, False
    except Exception as err:
        return False, str(err), None, False

