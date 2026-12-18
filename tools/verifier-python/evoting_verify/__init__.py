"""Verificatorul independent al sistemului de vot, scris în Python doar după docs/SPECIFICATIE.md.

Folosește biblioteca standard pentru tot protocolul (ristretto255, Ed25519, dovezile, registrul, numărarea, jurnalul)
și pachetele `cryptography` și `asn1crypto` doar pentru marca de timp RFC 3161 (CMS și certificate X.509).
"""

from .verifier import Report, verify_election

__all__ = ["Report", "verify_election"]
__version__ = "1.0.0"
