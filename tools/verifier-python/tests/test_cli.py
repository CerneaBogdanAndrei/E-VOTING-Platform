"""Linia de comandă: codurile de ieșire (0 trece, 1 pică, 2 date nevalide), JSON-ul, fluxul NDJSON și auditul Benaloh."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PACKAGE_DIR = ROOT / "tools" / "verifier-python"
sys.path.insert(0, str(PACKAGE_DIR))

from test_vectors import VECTORS, apply_changes  # noqa: E402

BASE = next(e for e in VECTORS["elections"] if e["name"] == "doua-scrutine-revot")["bundle"]


def run(*args: str) -> subprocess.CompletedProcess:
    env = {**os.environ, "PYTHONPATH": str(PACKAGE_DIR), "PYTHONIOENCODING": "utf-8"}
    return subprocess.run([sys.executable, "-m", "evoting_verify", *args], capture_output=True, text=True, encoding="utf-8", env=env, timeout=600)


class CliTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)

    def write(self, name: str, content: str) -> str:
        path = Path(self.dir.name) / name
        path.write_text(content, encoding="utf-8")
        return str(path)

    def test_valid_bundle_exits_0(self):
        result = run("--bundle", self.write("a.json", json.dumps(BASE)))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("REZULTATUL ESTE VERIFICAT", result.stdout)

    def test_modified_bundle_exits_1(self):
        variant = next(v for v in VECTORS["variants"] if v["name"] == "criptotext-schimbat")
        result = run("--bundle", self.write("b.json", json.dumps(apply_changes(BASE, variant["changes"]))))
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("VERIFICAREA A PICAT", result.stdout)

    def test_invalid_data_exits_2(self):
        self.assertEqual(run("--bundle", self.write("c.json", "{nu e json")).returncode, 2)
        self.assertEqual(run("--bundle", self.write("d.json", json.dumps({"election": {"id": "x"}}))).returncode, 2)
        self.assertEqual(run("--bundle", str(Path(self.dir.name) / "lipsa.json")).returncode, 2)
        self.assertEqual(run().returncode, 2)
        self.assertEqual(run("--bundle", self.write("e.json", json.dumps(BASE)), "--head", "nu-e-hash").returncode, 2)

    def test_json_report_and_published_head(self):
        head = f"{len(BASE['board'])}:{BASE['board'][-1]['hash'].upper()}"
        result = run("--bundle", self.write("f.json", json.dumps(BASE)), "--json", "--head", head)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertTrue(report["ok"])
        self.assertEqual([s["id"] for s in report["steps"]], ["keys", "chain", "timestamp", "credentials", "proofs", "aggregate", "decryption", "audit"])
        wrong = run("--bundle", self.write("g.json", json.dumps(BASE)), "--head", f"1:{'0' * 64}")
        self.assertEqual(wrong.returncode, 1)

    def test_require_timestamp(self):
        result = run("--bundle", self.write("h.json", json.dumps(BASE)), "--require-timestamp")
        self.assertEqual(result.returncode, 1)

    def test_ndjson_stream(self):
        header = {k: v for k, v in BASE.items() if k != "board"}
        header["head"] = {"seq": len(BASE["board"]), "hash": BASE["board"][-1]["hash"]}
        lines = [json.dumps({"header": header})] + [json.dumps({"entry": e}) for e in BASE["board"]]
        self.assertEqual(run("--bundle", self.write("i.ndjson", "\n".join(lines) + "\n")).returncode, 0)
        cut = run("--bundle", self.write("j.ndjson", "\n".join(lines[:-1]) + "\n"))
        self.assertEqual(cut.returncode, 2)
        self.assertIn("întrerupt", cut.stderr)

    def test_audit_ballot(self):
        b = VECTORS["ballots"]["single"]
        p = b["params"]
        bundle = {
            "election": {
                "id": p["electionId"],
                "publicKey": p["publicKey"],
                "candidates": [{"id": f"c{j}", "name": name, "position": j} for j, name in enumerate(["Ana", "Bogdan", "Corina"])],
                "trustees": [],
            },
            "registrations": [],
            "board": [],
        }
        bundle_file = self.write("k.json", json.dumps(bundle))
        honest = run("audit-ballot", "--bundle", bundle_file, "--file", self.write("l.json", json.dumps({"ciphertexts": b["ballot"]["ciphertexts"], "secrets": b["secrets"]})))
        self.assertEqual(honest.returncode, 0, honest.stdout + honest.stderr)
        self.assertIn("Bogdan", honest.stdout)
        lie = {"ciphertexts": b["ballot"]["ciphertexts"], "secrets": {**b["secrets"], "choice": 0}}
        self.assertEqual(run("audit-ballot", "--bundle", bundle_file, "--file", self.write("m.json", json.dumps(lie))).returncode, 1)
        broken = {"ciphertexts": b["ballot"]["ciphertexts"], "secrets": {"choice": 1, "randomness": []}}
        self.assertEqual(run("audit-ballot", "--bundle", bundle_file, "--file", self.write("n.json", json.dumps(broken))).returncode, 2)


if __name__ == "__main__":
    unittest.main()
