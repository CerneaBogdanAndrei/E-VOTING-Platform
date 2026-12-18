"""Verificatorul public: cei opt pași din docs/SPECIFICATIE.md, §16, în aceeași ordine și cu aceleași reguli."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable

from .encoding import (
    MISSING,
    coalesce,
    get,
    js_is_integer,
    js_str,
    js_truthy,
    parse_date_ms,
    same_number,
)
from .protocol import (
    Check,
    ElectionParams,
    Participant,
    ballot_hash,
    board_timestamp_statement,
    check_audit_chain,
    check_dealing,
    combine_partial_decryptions,
    combine_public_keys,
    compute_aggregate,
    contest_ranges,
    counted_entries,
    entry_hash,
    entry_to_ballot,
    genesis_hash,
    lagrange_coefficients,
    matches_commitment,
    verification_key,
    verify_ballot_proofs,
    verify_ballot_signature,
    verify_partial_decryption,
    verify_registration,
    verify_trustee_key,
)

STEP_ORDER = ["keys", "chain", "timestamp", "credentials", "proofs", "aggregate", "decryption", "audit"]
STEP_TITLES = {
    "keys": "Cheile trustees și cheia scrutinului",
    "chain": "Lanțul de hash-uri al registrului",
    "timestamp": "Marca de timp de la închidere (RFC 3161)",
    "credentials": "Semnăturile și credentialele înregistrate",
    "proofs": "Dovezile zero-knowledge ale buletinelor",
    "aggregate": "Agregatul homomorf, recalculat de la zero",
    "decryption": "Decriptările parțiale și rezultatul",
    "audit": "Jurnalul de audit, cu lanțul lui de hash-uri",
}
MAX_LISTED_FAILURES = 50
# Cât poate fi ora mărcii de timp înaintea ultimului buletin marcat (ceasul serverului față de cel al autorității), SPECIFICATIE §16.3
TIMESTAMP_CLOCK_SKEW_MS = 5 * 60_000


def count(n: int, one: str, many: str) -> str:
    """Numărul cu substantivul acordat, ca în română: „1 buletin”, „5 buletine”, „20 de buletine”, „101 buletine”."""
    if n == 1:
        return f"1 {one}"
    last_two = abs(n) % 100
    return f"{n} {'de ' if n != 0 and (last_two == 0 or last_two >= 20) else ''}{many}"


class BundleError(ValueError):
    """Datele nu sunt un pachet de audit (codul de ieșire 2)."""


@dataclass
class Step:
    id: str
    title: str
    status: str = "ok"
    details: list[str] = field(default_factory=list)
    failures: list[dict[str, str]] = field(default_factory=list)

    def fail(self, where: str, message: str) -> None:
        self.status = "fail"
        if len(self.failures) < MAX_LISTED_FAILURES:
            self.failures.append({"where": where, "message": message})


@dataclass
class Report:
    ok: bool
    steps: list[Step]
    head: str
    ballots: int

    def to_json(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "steps": [{"id": s.id, "title": s.title, "status": s.status, "details": s.details, "failures": s.failures} for s in self.steps],
            "head": self.head,
            "ballots": self.ballots,
        }


def check_bundle(bundle: Any) -> None:
    """Forma minimă a unui pachet de audit; altfel nu se poate verifica nimic (BundleError)."""
    if not isinstance(bundle, dict):
        raise BundleError("fișierul nu conține un obiect JSON")
    election = bundle.get("election")
    if not isinstance(election, dict):
        raise BundleError("lipsește „election”")
    if not isinstance(election.get("id"), str) or not election["id"]:
        raise BundleError("lipsește „election.id”")
    candidates = election.get("candidates")
    if not isinstance(candidates, list) or not all(isinstance(c, dict) and isinstance(c.get("id"), str) and js_is_integer(c.get("position")) for c in candidates):
        raise BundleError("„election.candidates” trebuie să fie o listă de opțiuni, fiecare cu „id” și „position”")
    trustees = election.get("trustees")
    if not isinstance(trustees, list) or not all(isinstance(t, dict) and isinstance(t.get("id"), str) for t in trustees):
        raise BundleError("„election.trustees” trebuie să fie o listă de trustees, fiecare cu „id”")
    if not isinstance(bundle.get("registrations"), list) or not all(isinstance(r, dict) for r in bundle["registrations"]):
        raise BundleError("„registrations” trebuie să fie o listă")
    if not isinstance(bundle.get("board"), list):
        raise BundleError("„board” trebuie să fie o listă")


def _key(v: Any) -> Any:
    """Cheie de dicționar pentru o valoare din JSON (obiectele și listele nu sunt niciodată egale între ele, ca în JavaScript)."""
    try:
        hash(v)
        return v
    except TypeError:
        return object()


def _content_key(e: Any) -> str | None:
    cts = get(e, "ciphertexts")
    if not isinstance(cts, list):
        return None
    return "|".join(f"{js_str(get(c, 'a') if isinstance(c, dict) else MISSING)}:{js_str(get(c, 'b') if isinstance(c, dict) else MISSING)}" for c in cts)


def verify_election(
    bundle: dict[str, Any],
    *,
    timestamp: Callable[[dict[str, Any], bytes], Any] | None = None,
    published_head: tuple[int, str] | None = None,
    require_timestamp: bool = False,
) -> Report:
    check_bundle(bundle)
    election = bundle["election"]
    board: list[Any] = bundle["board"]
    eid: str = election["id"]
    steps: list[Step] = []

    def step(sid: str) -> Step:
        s = Step(sid, STEP_TITLES[sid])
        steps.append(s)
        return s

    candidates = sorted(election["candidates"], key=lambda c: c["position"])
    n = len(candidates)

    def option_name(j: int) -> str:
        name = get(candidates[j], "name") if 0 <= j < n else MISSING
        return js_str(name) if not (name is MISSING or name is None) else f"poziția {j + 1}"

    layout_error: str | None = None
    sizes: list[int] = []
    for j, c in enumerate(candidates):
        k = coalesce(get(c, "contest"), 0)
        if same_number(k, len(sizes) - 1):
            sizes[-1] += 1
        elif same_number(k, len(sizes)):
            sizes.append(1)
        else:
            layout_error = f"Opțiunea {option_name(j)} nu e lângă celelalte opțiuni ale scrutinului ei de pe buletin"

    def contest_title(k: int) -> str:
        contests = get(election, "contests")
        if isinstance(contests, list):
            for c in contests:
                if same_number(get(c, "position"), k):
                    title = get(c, "title")
                    if not (title is MISSING or title is None):
                        return js_str(title)
                    break
        return f"scrutinul {k + 1}"

    ranges = [(0, n)] if layout_error or n == 0 else contest_ranges(ElectionParams(eid, "", n, sizes))
    threshold = coalesce(get(election, "threshold"), None)
    protocol = coalesce(get(election, "protocolVersion"), 1)
    v2 = isinstance(protocol, (int, float)) and not isinstance(protocol, bool) and protocol >= 2
    trustees: list[dict[str, Any]] = election["trustees"]

    def trustee_name(t: dict[str, Any]) -> str:
        return f"trustee-ul {js_str(coalesce(get(t, 'name'), t['id']))}"

    # 0. Cheile
    keys = step("keys")
    if not trustees:
        keys.fail("trustees", "Scrutinul publicat nu are niciun trustee, deci cheia lui nu poate fi verificată")
    # în configurare, trustees își trimit cheile pe rând: una care lipsește încă e o etapă, nu o problemă (SPECIFICATIE §16.1)
    draft = get(election, "status") == "draft"
    pending_keys = 0
    for t in trustees:
        share, proof = get(t, "publicKeyShare"), get(t, "keyProof")
        if not js_truthy(share) or not js_truthy(proof):
            if draft:
                pending_keys += 1
            else:
                keys.fail(trustee_name(t), "Lipsește cheia publică sau dovada Schnorr")
        elif not verify_trustee_key(eid, t["id"], share, proof):
            keys.fail(trustee_name(t), "Dovada Schnorr a cheii nu e validă")
    if v2:
        for t in trustees:
            share, proof = get(t, "publicKeyShare"), get(t, "keyProof")
            if not js_truthy(share) or not js_truthy(proof):
                continue
            commitment = get(t, "keyCommitment")
            if not js_truthy(commitment):
                keys.fail(trustee_name(t), "Lipsește angajamentul cheii (publicat înaintea ei)")
            elif not matches_commitment(eid, t["id"], share, proof, commitment):
                keys.fail(trustee_name(t), "Cheia dezvăluită nu corespunde angajamentului publicat înainte")
    if keys.status == "ok" and pending_keys > 0:
        keys.status = "skipped"
        missing = (
            "trustees nu și-au trimis încă cheile"
            if pending_keys == len(trustees)
            else f"{count(pending_keys, 'trustee nu și-a', 'trustees nu și-au')} trimis încă cheia"
        )
        keys.details.append(f"Scrutinul e în configurare: {missing}; cheile trimise până acum au dovezi valide")
    if keys.status == "ok":
        expected = combine_public_keys([t["publicKeyShare"] for t in trustees])
        if expected != get(election, "publicKey"):
            keys.fail("cheia scrutinului", "Y publicat ≠ Y₁ + … + Yₙ")
        else:
            keys.details.append(f"{count(len(trustees), 'cheie Yᵢ cu dovadă validă', 'chei Yᵢ cu dovezi valide')}; Y = ΣYᵢ")
            if v2:
                keys.details.append("Fiecare cheie corespunde angajamentului ei, publicat înainte ca vreo cheie să fie dezvăluită")
    participants = [Participant(t["id"], k + 1, coalesce(get(t, "publicKeyShare"), "")) for k, t in enumerate(trustees)]
    verification_keys: dict[Any, str] = {}
    if threshold is not None and keys.status == "ok":
        total = len(trustees)
        if not js_is_integer(threshold) or threshold < 1 or threshold > total:
            keys.fail("pragul", f"Pragul {js_str(threshold)} nu e între 1 și {total}")
        else:
            threshold = int(threshold)
            dealings = []
            pending_dkg = 0
            for k, t in enumerate(trustees):
                dkg = get(t, "dkg")
                if not js_truthy(dkg):
                    if draft:
                        pending_dkg += 1
                    else:
                        keys.fail(trustee_name(t), "Lipsește împărțirea cheii (runda a doua a generării distribuite)")
                    continue
                dealing = {"trusteeId": t["id"], **dkg} if isinstance(dkg, dict) else dkg
                problem = check_dealing(dealing, threshold, participants[k], participants)
                if problem:
                    keys.fail(trustee_name(t), problem)
                else:
                    dealings.append(dealing)
                if not js_truthy(get(t, "dkgConfirmed")):
                    if draft:
                        pending_dkg += 1
                    else:
                        keys.fail(trustee_name(t), "Nu a confirmat părțile primite (runda a treia)")
            if keys.status == "ok" and pending_dkg > 0:
                keys.status = "skipped"
                keys.details.append("Scrutinul e în configurare: generarea distribuită a cheii (t-din-n) nu e încă gata")
            elif keys.status == "ok":
                for p in participants:
                    verification_keys[p.trustee_id] = verification_key(dealings, p.index)
                keys.details.append(
                    f"Prag {threshold} din {total}: angajamente Feldman valide, toți trustees au confirmat părțile; cheile de verificare Y'ⱼ calculate public"
                )
    public_key = get(election, "publicKey")
    params = ElectionParams(eid, public_key, n, sizes if len(ranges) > 1 else None) if js_truthy(public_key) else None

    # 1. Lanțul
    chain = step("chain")
    prev: Any = genesis_hash(eid)
    prev_time = float("-inf")
    opens = parse_date_ms(get(election, "opensAt")) if js_truthy(get(election, "opensAt")) else None
    closes = parse_date_ms(get(election, "closesAt")) if js_truthy(get(election, "closesAt")) else None
    for k, e in enumerate(board):
        where = f"buletinul #{js_str(coalesce(get(e, 'seq'), k + 1))}"
        try:
            if not isinstance(e, dict):
                raise ValueError("intrarea nu e un obiect")
            if not same_number(e.get("seq"), k + 1):
                chain.fail(where, f"Poziție așteptată {k + 1}, găsită {js_str(get(e, 'seq'))} (ordinea a fost schimbată sau lipsesc intrări)")
            if get(e, "prevHash") != prev:
                chain.fail(where, "Hash-ul anterior nu corespunde intrării dinainte")
            t = parse_date_ms(get(e, "receivedAt"))
            if t is None:
                chain.fail(where, "Data primirii nu e validă")
            else:
                if t < prev_time:
                    chain.fail(where, "Data primirii e mai veche decât a intrării anterioare: ordinea în timp e încălcată")
                if opens is not None and t < opens:
                    chain.fail(where, "Buletin primit înainte de deschiderea votului")
                if closes is not None and t > closes:
                    chain.fail(where, "Buletin primit după închiderea votului")
                prev_time = t
            bh = ballot_hash(entry_to_ballot(eid, e))
            if bh != get(e, "ballotHash"):
                chain.fail(
                    where,
                    f"Conținutul a fost modificat: hash-ul recalculat al buletinului ({bh[:8]}…) ≠ cel publicat ({js_str(get(e, 'ballotHash'))[:8]}…)",
                )
            h = entry_hash(eid, get(e, "seq"), get(e, "prevHash"), bh, get(e, "receivedAt"))
            if h != get(e, "hash"):
                chain.fail(where, f"Hash-ul intrării recalculat ({h[:8]}…) ≠ codul de urmărire publicat ({js_str(get(e, 'hash'))[:8]}…)")
        except Exception as err:
            chain.fail(where, f"Intrare malformată: {err}")
        prev = get(e, "hash")
    head = js_str(get(board[-1], "hash")) if board else genesis_hash(eid)
    if published_head is not None:
        seq, published = published_head
        entry = {"hash": genesis_hash(eid)} if seq == 0 else (board[seq - 1] if 0 < seq <= len(board) else None)
        if entry is None:
            chain.fail(f"intrarea #{seq}", "Hash-ul publicat independent se referă la o intrare care nu mai există în registru")
        elif get(entry, "hash") != published.lower():
            chain.fail(f"intrarea #{seq}", "Registrul diferă de hash-ul publicat independent: istoria a fost rescrisă")
        else:
            chain.details.append(f"Intrarea #{seq} corespunde hash-ului publicat independent")
    if chain.status == "ok":
        chain.details.append(f"{count(len(board), 'intrare legată corect', 'intrări legate corect')}; ultimul hash {head[:16]}…")

    # 1b. Marca de timp
    stamp = step("timestamp")
    ts = coalesce(get(bundle, "timestamp"), None)
    status = get(election, "status")
    finished = status in ("closed", "tallied")
    if not js_truthy(ts):
        stamp.status = "fail" if require_timestamp and finished else "skipped"
        if stamp.status == "fail":
            stamp.failures.append({"where": "registrul", "message": "Scrutinul e închis, dar registrul nu are marcă de timp"})
        stamp.details.append(
            "Marca de timp se pune la închiderea votului"
            if not finished
            else "Registrul nu are (încă) marcă de timp: autoritatea de marcare a timpului n-a răspuns sau serverul nu o folosește"
            if v2
            else "Scrutin de dinainte de versiunea 1.0: fără marcă de timp"
        )
    else:
        where = "marca de timp"
        try:
            seq = get(ts, "boardSeq")
            if not js_is_integer(seq) or seq < 0 or seq > len(board):
                stamp.fail(where, f"Se referă la intrarea #{js_str(seq)}, care nu există în registru")
            else:
                seq = int(seq)
                expected_head = genesis_hash(eid) if seq == 0 else get(board[seq - 1], "hash")
                if get(ts, "boardHead") != expected_head:
                    stamp.fail(where, f"Hash-ul marcat nu e cel al intrării #{seq} din registru: registrul a fost rescris")
                if finished and seq != len(board):
                    stamp.fail(where, f"Marca acoperă {count(seq, 'buletin', 'buletine')}, registrul de la închidere are {len(board)}")
            if stamp.status == "ok":
                statement = board_timestamp_statement(eid, seq, get(ts, "boardHead"))
                if timestamp is not None:
                    check = timestamp(ts, statement)
                    for p in check.problems:
                        stamp.fail(where, p)
                    stamp.details.extend(check.details)
                else:
                    stamp.status = "skipped"
                    stamp.details.append(f"Marca se referă la registrul publicat ({count(seq, 'buletin', 'buletine')}); semnătura autorității nu a fost verificată")
                last = parse_date_ms(get(board[seq - 1], "receivedAt")) if seq > 0 else None
                marked = parse_date_ms(get(ts, "genTime"))
                if marked is None:
                    stamp.fail(where, "Ora mărcii nu e validă")
                elif last is not None and marked + TIMESTAMP_CLOCK_SKEW_MS < last:
                    stamp.fail(where, "Ora mărcii e mai veche decât ultimul buletin marcat (cu mai mult de 5 minute, diferența admisă între ceasuri)")
        except Exception as err:
            stamp.fail(where, f"Marcă malformată: {err}")

    # 2. Semnături și credentiale
    creds = step("credentials")
    registrations = bundle["registrations"]
    registered = {_key(get(r, "credentialPubkey")) for r in registrations}
    if len(registered) != len(registrations):
        creds.fail("lista de înregistrări", "Același credential apare de mai multe ori")
    registrar = get(election, "registrarPublicKey")
    if js_truthy(registrar):
        for r in registrations:
            cred = get(r, "credentialPubkey")
            if not verify_registration(registrar, eid, cred, get(r, "registrarSignature")):
                creds.fail(f"înregistrarea {js_str(cred)[:12]}…", "Lipsește semnătura autorității de înregistrare sau nu e validă")
    revote = get(election, "allowRevote") is True
    seen: dict[Any, Any] = {}
    replaced = 0
    contents: dict[str, Any] = {}
    for k, e in enumerate(board):
        where = f"buletinul #{js_str(coalesce(get(e, 'seq'), k + 1))}"
        credential = _key(get(e, "credentialPubkey"))
        if credential not in registered:
            creds.fail(where, "Credentialul nu figurează în lista publică de înregistrări")
        first = seen.get(credential)
        if first is not None and not revote:
            creds.fail(where, f"Credentialul a mai votat la buletinul #{js_str(first)}")
        elif first is not None:
            replaced += 1
        else:
            seen[credential] = coalesce(get(e, "seq"), k + 1)
        try:
            signature_ok = verify_ballot_signature(entry_to_ballot(eid, e))
        except Exception:
            signature_ok = False
        if not signature_ok:
            creds.fail(where, "Semnătura credentialului nu e validă")
        content = _content_key(e)
        if content is not None:
            copy = contents.get(content)
            if copy is not None:
                creds.fail(where, f"Repetă criptotextele buletinului #{js_str(copy)}: un buletin vechi a fost pus din nou în registru")
            else:
                contents[content] = coalesce(get(e, "seq"), k + 1)
    if creds.status == "ok":
        creds.details.append(
            (
                f"{count(len(board), 'semnătură validă', 'semnături valide')}; revotul e permis: "
                + (
                    "nimeni nu a votat din nou"
                    if replaced == 0
                    else f"{count(replaced, 'buletin înlocuit', 'buletine înlocuite')} de un vot ulterior al aceluiași credential"
                )
                + ", se numără ultimul"
            )
            if revote
            else f"{count(len(board), 'semnătură validă', 'semnături valide')}, fiecare credential votează o singură dată"
        )
        voted = len(seen)
        creds.details.append(f"{count(len(registrations), 'credential înregistrat', 'credentiale înregistrate')}, {voted} {'a votat' if voted == 1 else 'au votat'}")
        if js_truthy(registrar) and registrations:
            creds.details.append(
                "Înregistrarea e semnată de autoritatea de înregistrare"
                if len(registrations) == 1
                else f"Toate cele {count(len(registrations), '', 'înregistrări')} sunt semnate de autoritatea de înregistrare"
            )

    # 3. Dovezile ZK
    proofs = step("proofs")
    if layout_error:
        proofs.fail("opțiunile de pe buletin", layout_error)
    elif params is None:
        proofs.status = "skipped"
        proofs.details.append("Cheia scrutinului lipsește")
    else:
        for k, e in enumerate(board):
            try:
                check = verify_ballot_proofs(params, entry_to_ballot(eid, e))
            except Exception as err:
                check = Check(False, str(err))
            if check.ok:
                continue
            where = f"buletinul #{js_str(coalesce(get(e, 'seq'), k + 1))}"
            proofs.fail(f"{where}, {option_name(check.candidate)}" if check.candidate is not None else where, check.reason)
        if proofs.status == "ok":
            proofs.details.append(
                f"{count(len(board), 'buletin', 'buletine')} × {count(n, 'dovadă 0/1', 'dovezi 0/1')} + câte o dovadă a sumei în fiecare din cele {count(len(ranges), 'scrutin', 'scrutine')} de pe buletin: toate valide"
                if len(ranges) > 1
                else f"{count(len(board), 'buletin', 'buletine')} × {count(n, 'dovadă 0/1', 'dovezi 0/1')} + dovada sumei: toate valide"
            )

    # 4. Agregatul
    counted = counted_entries(board, revote)
    aggregate_step = step("aggregate")
    tally = get(bundle, "tally")
    published = coalesce(get(tally, "aggregate"), None)
    recomputed = None
    try:
        recomputed = compute_aggregate(n, counted)
    except Exception as err:
        aggregate_step.fail("registrul", str(err))
    cancelled = status == "cancelled"
    if not js_truthy(published):
        aggregate_step.status = "fail" if aggregate_step.status == "fail" else "skipped"
        aggregate_step.details.append(
            "Scrutinul a fost anulat înainte de închidere: nu există agregat" if cancelled else "Agregatul nu a fost publicat încă (votul nu e închis)"
        )
    elif recomputed is not None:
        if not isinstance(published, list) or len(published) != n:
            aggregate_step.fail("agregat", f"Se așteaptă {n} criptotexte agregate")
        else:
            for j, ct in enumerate(recomputed):
                if ct["a"] != get(published[j], "a") or ct["b"] != get(published[j], "b"):
                    aggregate_step.fail(f"candidatul {option_name(j)}", "Agregatul publicat nu e suma criptotextelor din registru")
        if aggregate_step.status == "ok":
            aggregate_step.details.append(
                ("Singurul buletin coincide cu agregatul publicat" if len(board) == 1 else f"Suma celor {count(len(board), '', 'buletine')} coincide cu agregatul publicat")
                if len(counted) == len(board)
                else "Suma "
                + ("singurului buletin numărat" if len(counted) == 1 else f"celor {count(len(counted), '', 'buletine numărate')}")
                + f" (ultimul al fiecărui credential, din {len(board)} pe board) coincide cu agregatul publicat"
            )

    # 5. Decriptarea și rezultatul
    dec = step("decryption")
    result = get(bundle, "result")
    if not js_truthy(published) or not js_truthy(tally) or not js_truthy(result):
        dec.status = "skipped"
        dec.details.append("Scrutinul a fost anulat: nu se decriptează și nu se publică rezultat" if cancelled else "Rezultatul nu a fost publicat încă")
    elif aggregate_step.status == "fail":
        dec.fail("agregat", "Rezultatul nu poate fi verificat pe un agregat greșit")
    elif threshold is not None and not verification_keys:
        dec.fail("trustees", "Cheile de verificare t-din-n nu pot fi calculate (vezi primul pas)")
    else:
        partials = get(tally, "partials")
        if not isinstance(partials, list):
            partials = []
            dec.fail("decriptări parțiale", "Lista decriptărilor parțiale lipsește")
        contributors = []
        for k, t in enumerate(trustees):
            p = next((x for x in partials if get(x, "trusteeId") == t["id"]), None)
            if threshold is None or p is not None:
                contributors.append((t, k + 1, p))
        for t, _, p in contributors:
            if p is None:
                dec.fail(trustee_name(t), "Lipsește decriptarea parțială")
                continue
            key = coalesce(get(t, "publicKeyShare"), "") if threshold is None else verification_keys[t["id"]]
            check = verify_partial_decryption(eid, key, published, p)
            if not check.ok:
                dec.fail(f"{trustee_name(t)}, {option_name(check.candidate)}" if check.candidate is not None else trustee_name(t), check.reason)
        known_trustees = {t["id"] for t in trustees}
        ids = [_key(get(p, "trusteeId")) for p in partials]
        if any(i not in known_trustees for i in ids) or len(set(ids)) != len(partials):
            dec.fail("decriptări parțiale", "Decriptări de la trustees necunoscuți sau dublate")
        if threshold is None and len(partials) != len(trustees):
            dec.fail("decriptări parțiale", "Numărul decriptărilor nu corespunde numărului de trustees")
        if threshold is not None and len(contributors) < threshold:
            shown = "Este o singură decriptare" if len(contributors) == 1 else f"Sunt {count(len(contributors), '', 'decriptări')}"
            dec.fail("decriptări parțiale", f"{shown}, pragul cere {threshold}")
        if dec.status == "ok":
            try:
                counts_list = get(result, "counts")
                if not isinstance(counts_list, list):
                    raise ValueError("rezultatul publicat nu are lista de voturi")
                known = {c["id"] for c in candidates}
                listed: set[str] = set()
                for x in counts_list:
                    cid = js_str(get(x, "candidateId"))
                    if cid not in known:
                        dec.fail("rezultatul publicat", f"Conține opțiunea „{cid}”, care nu e pe buletin")
                    elif cid in listed:
                        dec.fail("rezultatul publicat", f"Opțiunea „{cid}” apare de mai multe ori")
                    listed.add(cid)
                ordered = [p for _, _, p in contributors]
                coefficients = None if threshold is None else lagrange_coefficients([idx for _, idx, _ in contributors])
                counts = combine_partial_decryptions(published, ordered, len(counted), coefficients)
                for j, votes in enumerate(counts):
                    c = candidates[j]
                    claimed = next((get(x, "votes") for x in counts_list if get(x, "candidateId") == c["id"]), MISSING)
                    if not same_number(claimed, votes):
                        shown = "—" if claimed is MISSING or claimed is None else js_str(claimed)
                        dec.fail(f"candidatul {js_str(coalesce(get(c, 'name'), c['id']))}", f"Rezultatul publicat spune {shown}, decriptarea dă {votes}")
                if not same_number(get(result, "totalBallots"), len(counted)):
                    dec.fail("total buletine", f"Publicat {js_str(get(result, 'totalBallots'))}, numărate în registru {len(counted)}")
                for k, (lo, hi) in enumerate(ranges):
                    total = sum(counts[lo:hi])
                    if total != len(counted):
                        dec.fail(
                            contest_title(k) if len(ranges) > 1 else "totaluri", f"Suma voturilor ({total}) ≠ numărul de buletine numărate ({len(counted)})"
                        )
                if dec.status == "ok":
                    totals = ", ".join(map(str, counts))
                    dec.details.append(
                        f"{count(len(partials), 'decriptare cu dovezi valide', 'decriptări cu dovezi valide')}; totaluri: {totals}"
                        if threshold is None
                        else f"{count(len(contributors), 'decriptare', 'decriptări')} (pragul: {threshold} din {len(trustees)}) cu dovezi față de Y'ⱼ, combinate prin interpolare Lagrange; totaluri: {totals}"
                    )
            except Exception as err:
                dec.fail("combinare", str(err))

    # 6. Jurnalul de audit
    audit = step("audit")
    log = coalesce(get(bundle, "auditLog"), None)
    if not js_truthy(log):
        if v2:
            audit.fail("jurnalul", "Serverul nu a publicat jurnalul de audit")
        else:
            audit.status = "skipped"
            audit.details.append("Scrutin de dinainte de versiunea 1.0: jurnalul nu are lanț de hash-uri")
    elif not isinstance(log, list):
        audit.fail("jurnalul", "Jurnalul nu are forma așteptată")
    else:
        for where, message in check_audit_chain(eid, log):
            audit.fail(where, message)
        if v2:
            commits = [k for k, x in enumerate(log) if get(x, "action") == "trustee.commit"]
            reveals = [k for k, x in enumerate(log) if get(x, "action") == "trustee.key"]
            committed = {re.sub(r"^trustee:", "", js_str(get(log[k], "actor"))) for k in commits}
            for t in trustees:
                if js_truthy(get(t, "publicKeyShare")) and t["id"] not in committed:
                    audit.fail(trustee_name(t), "Jurnalul nu conține angajamentul cheii lui")
            if reveals and commits and min(reveals) < max(commits):
                audit.fail(f"intrarea #{min(reveals) + 1} din jurnal", "O cheie a fost dezvăluită înainte ca toți trustees să-și fi publicat angajamentul")
        if audit.status == "ok":
            audit.details.append(
                f"{count(len(log), 'intrare legată corect', 'intrări legate corect')}; ultima: {js_str(coalesce(get(log[-1], 'action'), '—')) if log else '—'}"
            )
            if v2 and any(get(x, "action") == "trustee.commit" for x in log):
                audit.details.append("Toate angajamentele cheilor apar în jurnal înaintea primei chei dezvăluite")

    return Report(all(s.status != "fail" for s in steps), steps, head, len(board))
