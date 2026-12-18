"""Linia de comandă: verificarea unui scrutin (din fișier sau de pe server) și auditul unui buletin (Benaloh).

Coduri de ieșire: 0 = verificarea trece, 1 = verificarea pică, 2 = datele nu se pot verifica (fișier lipsă sau
nevalid, nu e un pachet de audit, server indisponibil).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from .encoding import get, js_is_integer
from .protocol import ElectionParams, audit_ballot
from .rfc3161 import load_roots, timestamp_verifier
from .verifier import STEP_ORDER, BundleError, check_bundle, verify_election

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_INVALID = 2

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_TSA_ROOT = ROOT / "packages" / "api" / "src" / "timestamp" / "freetsa-root.pem"

ICONS = {"ok": "✓", "fail": "✗", "skipped": "–"}


class InvalidInput(Exception):
    """Datele nu se pot verifica (codul de ieșire 2)."""


def _color(text: str, code: str) -> str:
    return f"\033[{code}m{text}\033[0m" if sys.stdout.isatty() else text


def parse_bundle_text(text: str) -> dict[str, Any]:
    """Pachetul de audit: un document JSON sau fluxul NDJSON (antetul, apoi câte o linie per intrare)."""
    try:
        data = json.loads(text)
        if not (isinstance(data, dict) and "header" in data and "election" not in data):
            return data
    except json.JSONDecodeError:
        pass
    header = None
    board: list[Any] = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as err:
            raise InvalidInput(f"nu e JSON (linia {number}: {err.msg})") from None
        if isinstance(item, dict) and "header" in item:
            header = item["header"]
        elif isinstance(item, dict) and "entry" in item:
            board.append(item["entry"])
    if not isinstance(header, dict):
        raise InvalidInput("nu e JSON și nici flux NDJSON cu antet")
    expected = get(get(header, "head"), "seq")
    if js_is_integer(expected) and len(board) != expected:
        raise InvalidInput(f"fluxul s-a întrerupt: {len(board)} din {expected} buletine")
    return {**header, "board": board}


def load_bundle(args: argparse.Namespace) -> dict[str, Any]:
    if args.bundle:
        try:
            text = Path(args.bundle).read_text(encoding="utf-8")
        except OSError as err:
            raise InvalidInput(f"fișierul {args.bundle} nu se poate citi: {err.strerror or err}") from None
        except UnicodeDecodeError:
            raise InvalidInput(f"fișierul {args.bundle} nu e text UTF-8") from None
        return parse_bundle_text(text)
    if not args.api or not args.election:
        raise InvalidInput("dă --bundle FIȘIER sau --api URL împreună cu --election ID")
    url = f"{args.api.rstrip('/')}/elections/{urllib.parse.quote(args.election, safe='')}/audit-bundle"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/json"}), timeout=120) as res:
            text = res.read().decode("utf-8")
    except urllib.error.HTTPError as err:
        raise InvalidInput(f"serverul a răspuns cu {err.code} la {url}") from None
    except (urllib.error.URLError, TimeoutError, OSError) as err:
        raise InvalidInput(f"serverul nu răspunde ({url}): {getattr(err, 'reason', err)}") from None
    if args.save:
        Path(args.save).write_text(text, encoding="utf-8")
    return parse_bundle_text(text)


def parse_head(value: str | None) -> tuple[int, str] | None:
    if not value:
        return None
    m = re.fullmatch(r"(\d+):([0-9a-fA-F]{64})", value.strip())
    if not m:
        raise InvalidInput("--head se dă ca SEQ:HASH, de exemplu 120:3fa4…")
    return int(m.group(1)), m.group(2).lower()


def tsa_roots(files: list[str] | None) -> list[Any]:
    pems = []
    for path in [str(DEFAULT_TSA_ROOT), *(files or [])]:
        try:
            pems.append(Path(path).read_bytes())
        except OSError as err:
            raise InvalidInput(f"certificatul {path} nu se poate citi: {err.strerror or err}") from None
    try:
        return load_roots(pems)
    except ValueError as err:
        raise InvalidInput(f"certificatele rădăcină nu se pot citi: {err}") from None


def cmd_verify(args: argparse.Namespace) -> int:
    bundle = load_bundle(args)
    try:
        check_bundle(bundle)
    except BundleError as err:
        raise InvalidInput(f"nu e un pachet de audit: {err}") from None
    election = bundle["election"]
    head = parse_head(args.head)
    roots = tsa_roots(args.tsa_ca)
    started = time.perf_counter()
    report = verify_election(bundle, timestamp=timestamp_verifier(roots), published_head=head, require_timestamp=args.require_timestamp)
    elapsed = time.perf_counter() - started

    if args.json:
        print(json.dumps({**report.to_json(), "totalMs": round(elapsed * 1000), "verifier": "python"}, ensure_ascii=False, indent=2))
    else:
        print(f"\n{get(election, 'title', '')}  [{election['id']}]")
        print(f"Stare: {get(election, 'status', '—')} · {len(bundle['board'])} buletine · {len(bundle['registrations'])} credentiale înregistrate\n")
        for i, s in enumerate(report.steps):
            icon = ICONS[s.status]
            icon = _color(icon, "32" if s.status == "ok" else "31" if s.status == "fail" else "33")
            print(f"{icon} {i}. {s.title}")
            for d in s.details:
                print(f"     {d}")
            for f in s.failures:
                print(f"     {_color(f['where'] + ':', '31')} {f['message']}")
        print(f"\nUltimul hash al registrului: {report.head}")
        print(f"Verificare completă în {elapsed:.2f} s (verificatorul independent, Python)")
        partial = next(s for s in report.steps if s.id == "decryption").status == "skipped"
        if not report.ok:
            print("\n" + _color("VERIFICAREA A PICAT: rezultatul nu este de încredere.", "31"))
        elif partial:
            print("\n" + _color("REGISTRUL ESTE VERIFICAT.", "32") + " Rezultatul nu e publicat; se verifică după numărare.")
        else:
            print("\n" + _color("REZULTATUL ESTE VERIFICAT.", "32"))
    return EXIT_OK if report.ok else EXIT_FAILED


def election_params(election: dict[str, Any]) -> ElectionParams:
    candidates = sorted(election["candidates"], key=lambda c: c["position"])
    sizes: list[int] = []
    for c in candidates:
        k = c.get("contest") or 0
        if k == len(sizes) - 1:
            sizes[-1] += 1
        elif k == len(sizes):
            sizes.append(1)
        else:
            raise InvalidInput("opțiunile unui scrutin de pe buletin nu sunt consecutive")
    if not isinstance(election.get("publicKey"), str):
        raise InvalidInput("scrutinul nu are încă cheia publică")
    return ElectionParams(election["id"], election["publicKey"], len(candidates), sizes if len(sizes) > 1 else None)


def cmd_audit_ballot(args: argparse.Namespace) -> int:
    bundle = load_bundle(args)
    try:
        check_bundle(bundle)
    except BundleError as err:
        raise InvalidInput(f"nu e un pachet de audit: {err}") from None
    election = bundle["election"]
    params = election_params(election)
    if args.file:
        try:
            audited = json.loads(Path(args.file).read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as err:
            raise InvalidInput(f"buletinul auditat nu se poate citi: {err}") from None
    elif args.code and args.api:
        code = re.sub(r"[\s-]", "", args.code.upper())
        url = f"{args.api.rstrip('/')}/elections/{urllib.parse.quote(election['id'], safe='')}/audited-ballots/{urllib.parse.quote(code, safe='')}"
        try:
            with urllib.request.urlopen(url, timeout=60) as res:
                audited = json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            raise InvalidInput(f"serverul a răspuns cu {err.code}: buletinul cu codul {args.code} nu există") from None
        except (urllib.error.URLError, OSError, json.JSONDecodeError) as err:
            raise InvalidInput(f"buletinul auditat nu se poate descărca: {err}") from None
    else:
        raise InvalidInput("dă --file BULETIN.json sau --code COD (cu --api)")
    ok, reason, choices, malformed = audit_ballot(params, get(audited, "ciphertexts", None), get(audited, "secrets", None))
    candidates = sorted(election["candidates"], key=lambda c: c["position"])
    if malformed:
        raise InvalidInput(reason)
    if ok and choices is not None:
        names = ", ".join(str(candidates[c].get("name", f"poziția {c + 1}")) for c in choices)
        print(_color("Buletinul auditat corespunde opțiunii declarate:", "32") + f" {names}")
        return EXIT_OK
    print(_color("Buletinul auditat NU corespunde opțiunii declarate:", "31") + f" {reason}")
    return EXIT_FAILED


def build_parser(command: str) -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--bundle", help="pachetul de audit salvat (JSON sau NDJSON)")
    common.add_argument("--api", help="adresa serverului, de exemplu http://localhost:3000")
    common.add_argument("--election", help="ID-ul scrutinului (cu --api)")
    common.add_argument("--save", help="salvează pachetul descărcat în acest fișier")
    if command == "audit-ballot":
        p = argparse.ArgumentParser(prog="python -m evoting_verify audit-ballot", parents=[common], description="Auditul unui buletin (provocarea Benaloh)")
        p.add_argument("--file", help="buletinul auditat (JSON, ca de la GET /elections/:id/audited-ballots/:cod)")
        p.add_argument("--code", help="codul buletinului auditat (cu --api)")
        return p
    p = argparse.ArgumentParser(
        prog="python -m evoting_verify",
        parents=[common],
        description="Verificatorul independent al scrutinelor (docs/SPECIFICATIE.md). Ieșire: 0 trece, 1 pică, 2 date nevalide.",
    )
    p.add_argument("--head", help="hash-ul publicat independent, SEQ:HASH")
    p.add_argument("--tsa-ca", action="append", metavar="PEM", help="încă un certificat rădăcină de încredere pentru marca de timp (pe lângă FreeTSA)")
    p.add_argument("--require-timestamp", action="store_true", help="un scrutin închis fără marcă de timp pică")
    p.add_argument("--json", action="store_true", help="raportul ca JSON")
    return p


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
        except (AttributeError, ValueError):
            pass
    argv = list(sys.argv[1:] if argv is None else argv)
    command = "audit-ballot" if argv[:1] == ["audit-ballot"] else "verify"
    if command == "audit-ballot":
        argv = argv[1:]
    args = build_parser(command).parse_args(argv)
    try:
        return cmd_audit_ballot(args) if command == "audit-ballot" else cmd_verify(args)
    except InvalidInput as err:
        print(f"Date nevalide sau incomplete: {err}", file=sys.stderr)
        return EXIT_INVALID


__all__ = ["main", "STEP_ORDER"]
