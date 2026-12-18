"""Verificatorul în Python pe vectorii de test generați din implementarea de referință (docs/test-vectors.json)."""

from __future__ import annotations

import base64
import copy
import hashlib
import json
import sys
import unicodedata
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "verifier-python"))

from evoting_verify import ed25519  # noqa: E402
from evoting_verify.encoding import (  # noqa: E402
    IDENTITY,
    G,
    canonical_json,
    hash_object,
    hash_parts,
    hash_to_scalar,
    length_prefixed,
    point_from_hex,
    point_to_hex,
    scalar_from_hex,
    scalar_to_hex,
    sha256_hex,
    small,
)
from evoting_verify.group import Q, FormatError  # noqa: E402
from evoting_verify.protocol import (  # noqa: E402
    DOMAIN_DECRYPTION,
    DOMAIN_TRUSTEE_KEY,
    ElectionParams,
    Participant,
    audit_ballot,
    audit_entry_hash,
    audit_genesis,
    auth_message,
    baby_step_giant_step,
    ballot_digest,
    ballot_hash,
    ballot_signature_message,
    board_timestamp_statement,
    check_audit_chain,
    check_complaint,
    check_dealing,
    cnp_hmac,
    cnp_pseudonym,
    combine_public_keys,
    encrypt,
    entry_hash,
    genesis_hash,
    key_commitment,
    lagrange_coefficients,
    registration_message,
    share_mask,
    verification_key,
    verify_ballot_proofs,
    verify_ballot_signature,
    verify_equal_logs,
    verify_registration,
    verify_schnorr,
    verify_trustee_key,
    verify_zero_one,
)
from evoting_verify.rfc3161 import load_roots, timestamp_verifier, verify_timestamp_token  # noqa: E402
from evoting_verify.verifier import verify_election  # noqa: E402

VECTORS = json.loads((ROOT / "docs" / "test-vectors.json").read_text(encoding="utf-8"))
ROOTS = load_roots([(ROOT / VECTORS["rfc3161"]["root"]).read_bytes()])


def apply_changes(bundle: dict, changes: list[dict]) -> dict:
    out = copy.deepcopy(bundle)
    for change in changes:
        target = out
        *parents, last = change["path"]
        for key in parents:
            target = target[key]
        if change.get("remove"):
            del target[last]
        else:
            target[last] = copy.deepcopy(change["value"])
    return out


def params_of(p: dict) -> ElectionParams:
    return ElectionParams(p["electionId"], p["publicKey"], p["candidateCount"], p.get("contests"))


class GroupTest(unittest.TestCase):
    v = VECTORS["group"]

    def test_constants(self):
        self.assertEqual(int(self.v["q"]), Q)
        self.assertEqual(point_to_hex(G), self.v["generator"])
        self.assertEqual(point_to_hex(IDENTITY), self.v["identity"])

    def test_rfc9496_multiples(self):
        for k, expected in enumerate(self.v["rfc9496Multiples"]):
            self.assertEqual(point_to_hex(small(k)), expected, f"B[{k}]")
            self.assertEqual(point_to_hex(point_from_hex(expected)), expected)

    def test_multiples_and_additions(self):
        for m in self.v["multiples"]:
            self.assertEqual(point_to_hex(G.mul(int(m["k"]))), m["point"])
        for a in self.v["additions"]:
            pa, pb = point_from_hex(a["a"]), point_from_hex(a["b"])
            self.assertEqual(point_to_hex(pa.add(pb)), a["sum"])
            self.assertEqual(point_to_hex(pa.sub(pb)), a["difference"])

    def test_invalid_points(self):
        for x in self.v["invalidPoints"]:
            with self.assertRaises(FormatError, msg=x["reason"]):
                point_from_hex(x["hex"])

    def test_scalars(self):
        for s in self.v["scalars"]:
            self.assertEqual(scalar_to_hex(int(s["value"])), s["hex"])
            self.assertEqual(scalar_from_hex(s["hex"]), int(s["value"]))
        for s in self.v["invalidScalars"]:
            with self.assertRaises(FormatError, msg=s["reason"]):
                scalar_from_hex(s["hex"])
        for w in self.v["wideReduction"]:
            self.assertEqual(scalar_to_hex(int.from_bytes(bytes.fromhex(w["bytes"]), "little") % Q), w["scalar"])


class EncodingTest(unittest.TestCase):
    v = VECTORS["encodings"]

    def test_canonical_json(self):
        for x in self.v["canonicalJson"]:
            self.assertEqual(canonical_json(x["value"]), x["canonical"])
            self.assertEqual(hash_object(x["value"]), x["sha256"])

    def test_length_prefixed(self):
        for x in self.v["lengthPrefixed"]:
            self.assertEqual(length_prefixed(x["parts"]).hex(), x["encoded"])
            self.assertEqual(hash_parts(x["parts"]), x["sha256"])

    def test_hash_to_scalar(self):
        for x in self.v["hashToScalar"]:
            self.assertEqual(scalar_to_hex(hash_to_scalar(x["domain"], x["parts"])), x["scalar"])
            self.assertEqual(hashlib.sha512(x["text"].encode()).digest() and x["text"], x["text"])

    def test_sha256(self):
        for x in self.v["sha256"]:
            self.assertEqual(sha256_hex(x["utf8"]), x["sha256"])


class Ed25519Test(unittest.TestCase):
    v = VECTORS["ed25519"]

    def test_valid(self):
        for x in self.v["valid"]:
            self.assertTrue(ed25519.verify(x["publicKey"], bytes.fromhex(x["message"]), x["signature"]), x["name"])

    def test_invalid(self):
        for x in self.v["invalid"]:
            self.assertFalse(ed25519.verify(x["publicKey"], bytes.fromhex(x["message"]), x["signature"]), x["name"])

    def test_credential_pubkeys(self):
        for x in self.v["credentialPubkeys"]:
            self.assertEqual(ed25519.is_credential_pubkey(x["publicKey"]), x["valid"], x["reason"])


class ProofsTest(unittest.TestCase):
    v = VECTORS["proofs"]

    def test_elgamal(self):
        for x in self.v["elgamal"]:
            self.assertEqual(encrypt(point_from_hex(x["publicKey"]), x["m"], scalar_from_hex(x["r"])), x["ciphertext"])

    def test_schnorr(self):
        x = self.v["schnorr"]
        y = point_from_hex(x["publicKey"])
        self.assertTrue(verify_schnorr(x["domain"], x["context"], y, x["proof"]))
        self.assertFalse(verify_schnorr(x["domain"], x["context"], y, x["invalid"]))
        self.assertFalse(verify_schnorr(x["domain"], [*x["context"], "alt"], y, x["proof"]))

    def test_equal_logs(self):
        x = self.v["equalLogs"]
        pts = [point_from_hex(x[k]) for k in ("h", "u", "v")]
        self.assertTrue(verify_equal_logs(x["domain"], x["context"], *pts, x["proof"]))
        self.assertFalse(verify_equal_logs(x["domain"], x["context"], *pts, x["invalid"]))

    def test_zero_one(self):
        for x in self.v["zeroOne"]:
            y = point_from_hex(x["publicKey"])
            a, b = point_from_hex(x["ciphertext"]["a"]), point_from_hex(x["ciphertext"]["b"])
            self.assertTrue(verify_zero_one(x["context"], y, a, b, x["proof"]))
            self.assertFalse(verify_zero_one(x["context"], y, a, b, x["invalid"]))


class ProtocolTest(unittest.TestCase):
    def test_trustee_key_and_commitment(self):
        t = VECTORS["trustee"]
        self.assertTrue(verify_trustee_key(t["electionId"], t["trusteeId"], t["publicKeyShare"], t["proof"]))
        self.assertEqual(key_commitment(t["electionId"], t["trusteeId"], t["publicKeyShare"], t["proof"]), t["commitment"])
        self.assertEqual(combine_public_keys(t["combine"]["shares"]), t["combine"]["publicKey"])
        self.assertEqual(DOMAIN_TRUSTEE_KEY, VECTORS["proofs"]["domains"]["trusteeKey"])

    def test_ballots(self):
        for name in ("single", "multi"):
            b = VECTORS["ballots"][name]
            params = params_of(b["params"])
            ballot = b["ballot"]
            self.assertEqual(ballot_digest(ballot), b["digest"], name)
            self.assertEqual(ballot_signature_message(b["digest"]), b["signatureMessage"])
            self.assertEqual(ballot_hash(ballot), b["ballotHash"])
            self.assertTrue(verify_ballot_signature(ballot), name)
            self.assertTrue(verify_ballot_proofs(params, ballot).ok, name)
            ok, _, choices, _ = audit_ballot(params, ballot["ciphertexts"], b["secrets"])
            self.assertTrue(ok, name)
            self.assertEqual(choices, b["choice"] if isinstance(b["choice"], list) else [b["choice"]])
            lie = copy.deepcopy(b["secrets"])
            if "choices" in lie:
                lie["choices"][0] = (lie["choices"][0] + 1) % 2
            else:
                lie["choice"] = (lie["choice"] + 1) % 3
            self.assertFalse(audit_ballot(params, ballot["ciphertexts"], lie)[0])
            # un criptotext schimbat: dovada 0/1 a acelei poziții pică
            bad = copy.deepcopy(ballot)
            bad["ciphertexts"][0]["a"] = point_to_hex(G)
            self.assertEqual(verify_ballot_proofs(params, bad).candidate, 0)

    def test_board(self):
        v = VECTORS["board"]
        for g in v["genesis"]:
            self.assertEqual(genesis_hash(g["electionId"]), g["hash"])
        for e in v["entries"]:
            self.assertEqual(entry_hash(e["electionId"], e["seq"], e["prevHash"], e["ballotHash"], e["receivedAt"]), e["hash"])
        for t in v["timestamp"]:
            statement = board_timestamp_statement(t["electionId"], t["seq"], t["head"])
            self.assertEqual(statement.hex(), t["statement"])
            self.assertEqual(hashlib.sha256(statement).hexdigest(), t["imprint"])

    def test_audit_chain(self):
        v = VECTORS["auditChain"]
        for g in v["genesis"]:
            self.assertEqual(audit_genesis(g["electionId"]), g["hash"])
        for e in v["entries"]:
            self.assertEqual(audit_entry_hash(v["electionId"], e), e["hash"])
        self.assertEqual(check_audit_chain(v["electionId"], v["entries"]), [])
        changed = copy.deepcopy(v["entries"])
        changed[1]["actor"] = "altcineva"
        self.assertTrue(check_audit_chain(v["electionId"], changed))

    def test_messages(self):
        m = VECTORS["messages"]
        r = m["registration"]
        self.assertEqual(registration_message(r["electionId"], r["credentialPubkey"]), r["message"])
        self.assertTrue(verify_registration(r["registrarPublicKey"], r["electionId"], r["credentialPubkey"], r["signature"]))
        self.assertFalse(verify_registration(r["registrarPublicKey"], r["electionId"] + "x", r["credentialPubkey"], r["signature"]))
        a = m["auth"]
        self.assertEqual(auth_message(a["electionId"], a["credentialPubkey"], a["nonce"]), a["message"])
        self.assertTrue(ed25519.verify_text(a["credentialPubkey"], a["message"], a["signature"]))
        c = m["cnp"]
        self.assertEqual(cnp_pseudonym(c["key"], c["electionId"], c["cnp"]), c["pseudonym"])
        self.assertEqual(cnp_hmac(c["key"], c["cnp"]), c["protocol1"])

    def test_dkg(self):
        v = VECTORS["dkg"]
        eid = v["electionId"]
        participants = [Participant(p["trusteeId"], p["index"], p["publicKeyShare"]) for p in v["participants"]]
        for k, d in enumerate(v["dealings"]):
            self.assertIsNone(check_dealing(d, v["threshold"], participants[k], participants))
        broken = copy.deepcopy(v["dealings"][0])
        broken["commitments"] = broken["commitments"][:1]
        self.assertIsNotNone(check_dealing(broken, v["threshold"], participants[0], participants))
        for m in v["masks"]:
            self.assertEqual(scalar_to_hex(share_mask(eid, m["from"], m["to"], point_from_hex(m["sharedKey"]))), m["mask"])
        for vk in v["verificationKeys"]:
            self.assertEqual(verification_key(v["dealings"], vk["index"]), vk["verificationKey"])
        c = v["complaint"]
        complainer = next(p for p in participants if p.trustee_id == c["complainer"])
        dealer = next(p for p in participants if p.trustee_id == c["dealer"])
        self.assertEqual(check_complaint(eid, complainer, dealer, v["dealings"][0], c["complaint"]), c["justified"])
        self.assertEqual(check_complaint(eid, complainer, dealer, c["corruptedDealing"], c["complaint"]), c["justifiedOnCorrupted"])

    def test_lagrange_and_bsgs(self):
        for x in VECTORS["lagrange"]:
            self.assertEqual([scalar_to_hex(c) for c in lagrange_coefficients(x["indices"])], x["coefficients"])
        for x in VECTORS["babyStepGiantStep"]:
            self.assertEqual(baby_step_giant_step(point_from_hex(x["target"]), x["max"]), x["result"])

    def test_partial_decryption_domain(self):
        self.assertEqual(DOMAIN_DECRYPTION, VECTORS["proofs"]["domains"]["decryption"])


class KeyFileTest(unittest.TestCase):
    def test_open_v3(self):
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

        v = VECTORS["keyFile"]
        enc = v["file"]["encrypted"]
        meta = {k: x for k, x in v["file"].items() if k not in ("encrypted", "secret")}
        params = {k: enc[k] for k in ("kdf", "salt", "N", "r", "p", "cipher", "iv")}
        aad = canonical_json({**meta, "encryption": params})
        self.assertEqual(aad, v["aad"])
        password = unicodedata.normalize("NFKC", v["password"]).encode()
        key = Scrypt(salt=base64.b64decode(enc["salt"]), length=32, n=enc["N"], r=enc["r"], p=enc["p"]).derive(password)
        plain = AESGCM(key).decrypt(base64.b64decode(enc["iv"]), base64.b64decode(enc["ciphertext"]) + base64.b64decode(enc["tag"]), aad.encode())
        self.assertEqual(json.loads(plain), v["secret"])
        # metadate schimbate: decriptarea pică (A5)
        with self.assertRaises(Exception):
            AESGCM(key).decrypt(base64.b64decode(enc["iv"]), base64.b64decode(enc["ciphertext"]) + base64.b64decode(enc["tag"]), aad.replace("trustee", "altul").encode())


class TimestampTest(unittest.TestCase):
    v = VECTORS["rfc3161"]

    def test_freetsa_token(self):
        check = verify_timestamp_token(self.v["token"], bytes.fromhex(self.v["statement"]), ROOTS)
        self.assertTrue(check.ok, check.problems)
        self.assertEqual(hashlib.sha256(bytes.fromhex(self.v["statement"])).hexdigest(), self.v["imprint"])
        self.assertEqual(check.gen_time.isoformat(timespec="milliseconds").replace("+00:00", "Z"), self.v["genTime"])

    def test_other_statement_or_no_root(self):
        self.assertFalse(verify_timestamp_token(self.v["token"], bytes.fromhex(self.v["otherStatement"]), ROOTS).ok)
        untrusted = verify_timestamp_token(self.v["token"], bytes.fromhex(self.v["statement"]), [])
        self.assertFalse(untrusted.ok)
        self.assertTrue(any("rădăcină" in p for p in untrusted.problems))

    def test_tampered_token(self):
        der = bytearray(base64.b64decode(self.v["token"]))
        der[-20] ^= 0xFF
        self.assertFalse(verify_timestamp_token(base64.b64encode(bytes(der)).decode(), bytes.fromhex(self.v["statement"]), ROOTS).ok)
        self.assertFalse(verify_timestamp_token("nu e base64!", b"x", ROOTS).ok)

    def test_test_tsa_ber_token(self):
        t = self.v["testTsa"]
        roots = load_roots([(ROOT / t["root"]).read_bytes()])
        check = verify_timestamp_token(t["token"], bytes.fromhex(t["statement"]), roots)
        self.assertTrue(check.ok, check.problems)
        self.assertEqual(check.gen_time.isoformat(timespec="milliseconds").replace("+00:00", "Z"), t["genTime"])
        self.assertFalse(verify_timestamp_token(t["token"], bytes.fromhex(t["statement"]), ROOTS).ok)

    def test_published_time_must_match(self):
        check = timestamp_verifier(ROOTS)({"token": self.v["token"], "genTime": "2026-12-16T15:35:05.275Z"}, bytes.fromhex(self.v["statement"]))
        self.assertFalse(check.ok)


class ElectionsTest(unittest.TestCase):
    """Fiecare scrutin și fiecare variantă: aceeași stare a fiecărui pas ca verificatorul de referință (JavaScript)."""

    bases = {e["name"]: e for e in VECTORS["elections"]}

    def check(self, bundle: dict, expected: dict, name: str):
        report = verify_election(bundle, timestamp=timestamp_verifier(ROOTS))
        steps = {s.id: s.status for s in report.steps}
        self.assertEqual(steps, expected["steps"], f"{name}: {[(s.id, s.failures) for s in report.steps if s.status == 'fail']}")
        self.assertEqual(report.ok, expected["ok"], name)
        self.assertEqual(report.head, expected["head"], name)
        self.assertEqual(report.ballots, expected["ballots"], name)
        self.assertEqual(list(steps), ["keys", "chain", "timestamp", "credentials", "proofs", "aggregate", "decryption", "audit"])

    def test_complete_elections(self):
        for e in VECTORS["elections"]:
            with self.subTest(e["name"]):
                self.check(e["bundle"], e["expected"], e["name"])

    def test_timestamp_clock_skew(self):
        """Ora mărcii poate fi cu cel mult 5 minute înaintea ultimului buletin (ceasuri diferite), nu mai mult."""
        from datetime import datetime, timedelta, timezone

        from evoting_verify.rfc3161 import TimestampCheck
        from evoting_verify.verifier import TIMESTAMP_CLOCK_SKEW_MS

        base = self.bases["doua-scrutine-revot"]["bundle"]
        last = datetime.fromisoformat(base["board"][-1]["receivedAt"])

        def status(delta_ms: int) -> str:
            bundle = copy.deepcopy(base)
            when = (last + timedelta(milliseconds=delta_ms)).astimezone(timezone.utc)
            bundle["timestamp"] = {
                "boardSeq": len(bundle["board"]),
                "boardHead": bundle["board"][-1]["hash"],
                "tsaUrl": "https://tsa.test",
                "token": "AA==",
                "genTime": when.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            }
            report = verify_election(bundle, timestamp=lambda ts, statement: TimestampCheck(True))
            return next(s.status for s in report.steps if s.id == "timestamp")

        self.assertEqual(status(-1_000), "ok")
        self.assertEqual(status(-TIMESTAMP_CLOCK_SKEW_MS), "ok")
        self.assertEqual(status(-TIMESTAMP_CLOCK_SKEW_MS - 1), "fail")

    def test_variants(self):
        self.assertEqual(len(VECTORS["variants"]), 30)
        for v in VECTORS["variants"]:
            with self.subTest(v["name"]):
                self.check(apply_changes(self.bases[v["base"]]["bundle"], v["changes"]), v["expected"], v["name"])


if __name__ == "__main__":
    unittest.main()
