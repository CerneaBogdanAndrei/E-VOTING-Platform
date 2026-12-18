"""Verificarea mărcii de timp RFC 3161 de pe registru (docs/SPECIFICATIE.md, §14), cu asn1crypto și cryptography."""

from __future__ import annotations

import base64
import binascii
import hashlib
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from asn1crypto import cms, core, tsp
from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, ed448, ed25519, padding, rsa
from cryptography.x509.oid import ExtendedKeyUsageOID

from .encoding import datetime_ms, parse_date_ms

OID_SIGNED_DATA = "1.2.840.113549.1.7.2"
OID_TST_INFO = "1.2.840.113549.1.9.16.1.4"
OID_SHA256 = "2.16.840.1.101.3.4.2.1"



# CMS e BER (RFC 5652): eContent poate fi un OCTET STRING construit (din bucăți), cum îl scriu unele biblioteci.
# Clasele standard din asn1crypto îl acceptă doar primitiv (DER), deci aici sunt aceleași structuri, cu OctetString
# obișnuit (care lipește bucățile).
class _EncapsulatedContentInfo(core.Sequence):
    _fields = [("content_type", cms.ContentType), ("content", core.Any, {"explicit": 0, "optional": True})]


def _ber_length(data: bytes, at: int) -> tuple[int | None, int]:
    """Lungimea unui element BER care începe la `at` (None = nedefinită) și poziția conținutului."""
    first = data[at]
    if first < 0x80:
        return first, at + 1
    if first == 0x80:
        return None, at + 1
    count = first & 0x7F
    if count > 4 or at + 1 + count > len(data):
        raise ValueError("lungime BER nevalidă")
    return int.from_bytes(data[at + 1 : at + 1 + count], "big"), at + 1 + count


def _octet_string(data: bytes, at: int = 0) -> tuple[bytes, int]:
    """Valoarea unui OCTET STRING în BER: primitiv (04) sau construit (24), din bucăți, cu lungime definită sau nu."""
    tag = data[at]
    length, start = _ber_length(data, at + 1)
    if tag == 0x04:
        if length is None or start + length > len(data):
            raise ValueError("OCTET STRING primitiv nevalid")
        return data[start : start + length], start + length
    if tag != 0x24:
        raise ValueError("eContent nu e un OCTET STRING")
    out = bytearray()
    pos = start
    while True:
        if length is None:
            if data[pos : pos + 2] == b"\x00\x00":
                return bytes(out), pos + 2
        elif pos >= start + length:
            if pos != start + length:
                raise ValueError("OCTET STRING construit nevalid")
            return bytes(out), pos
        chunk, pos = _octet_string(data, pos)
        out += chunk


class _SignedData(core.Sequence):
    _fields = [
        ("version", cms.CMSVersion),
        ("digest_algorithms", cms.DigestAlgorithms),
        ("encap_content_info", _EncapsulatedContentInfo),
        ("certificates", cms.CertificateSet, {"implicit": 0, "optional": True}),
        ("crls", cms.RevocationInfoChoices, {"implicit": 1, "optional": True}),
        ("signer_infos", cms.SignerInfos),
    ]


class _ContentInfo(core.Sequence):
    _fields = [("content_type", cms.ContentType), ("content", core.Any, {"explicit": 0, "optional": True})]


_HASHES = {
    "sha1": hashes.SHA1,
    "sha224": hashes.SHA224,
    "sha256": hashes.SHA256,
    "sha384": hashes.SHA384,
    "sha512": hashes.SHA512,
}


@dataclass
class TimestampCheck:
    ok: bool
    details: list[str] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)
    gen_time: datetime | None = None
    tsa: str | None = None


def load_roots(pem_texts: list[bytes]) -> list[x509.Certificate]:
    roots: list[x509.Certificate] = []
    for pem in pem_texts:
        roots.extend(x509.load_pem_x509_certificates(pem))
    return roots


def _hash(name: str) -> hashes.HashAlgorithm:
    if name not in _HASHES:
        raise ValueError(f"algoritm de hash necunoscut: {name}")
    return _HASHES[name]()


def _verify_signature(public_key: Any, signature: bytes, data: bytes, algorithm: Any, digest_name: str) -> None:
    algo = algorithm.signature_algo
    try:
        hash_name = algorithm.hash_algo
    except ValueError:
        hash_name = digest_name
    if algo == "rsassa_pkcs1v15":
        if not isinstance(public_key, rsa.RSAPublicKey):
            raise ValueError("cheia nu e RSA")
        public_key.verify(signature, data, padding.PKCS1v15(), _hash(hash_name))
    elif algo == "rsassa_pss":
        if not isinstance(public_key, rsa.RSAPublicKey):
            raise ValueError("cheia nu e RSA")
        params = algorithm["parameters"]
        h = _hash(params["hash_algorithm"]["algorithm"].native)
        mgf_hash = _hash(params["mask_gen_algorithm"]["parameters"]["algorithm"].native)
        public_key.verify(signature, data, padding.PSS(mgf=padding.MGF1(mgf_hash), salt_length=params["salt_length"].native), h)
    elif algo == "ecdsa":
        if not isinstance(public_key, ec.EllipticCurvePublicKey):
            raise ValueError("cheia nu e ECDSA")
        public_key.verify(signature, data, ec.ECDSA(_hash(hash_name)))
    elif algo == "ed25519":
        if not isinstance(public_key, ed25519.Ed25519PublicKey):
            raise ValueError("cheia nu e Ed25519")
        public_key.verify(signature, data)
    elif algo == "ed448":
        if not isinstance(public_key, ed448.Ed448PublicKey):
            raise ValueError("cheia nu e Ed448")
        public_key.verify(signature, data)
    else:
        raise ValueError(f"algoritm de semnătură nesuportat: {algo}")


def _find_signer(signer_info: Any, certificates: list[Any]) -> Any:
    sid = signer_info["sid"]
    for cert in certificates:
        if sid.name == "issuer_and_serial_number":
            ias = sid.chosen
            if cert.issuer == ias["issuer"] and cert.serial_number == ias["serial_number"].native:
                return cert
        elif sid.name == "subject_key_identifier":
            if cert.key_identifier == sid.chosen.native:
                return cert
    raise ValueError("certificatul semnatarului lipsește din marcă")


def _valid_at(cert: x509.Certificate, when: datetime) -> bool:
    return cert.not_valid_before_utc <= when <= cert.not_valid_after_utc


def _is_ca(cert: x509.Certificate) -> bool:
    try:
        return bool(cert.extensions.get_extension_for_class(x509.BasicConstraints).value.ca)
    except x509.ExtensionNotFound:
        return False


def _der(cert: x509.Certificate) -> bytes:
    return cert.public_bytes(serialization.Encoding.DER)


def _chains_to_root(cert: x509.Certificate, pool: list[x509.Certificate], roots: set[bytes], when: datetime, depth: int = 0) -> bool:
    if not _valid_at(cert, when):
        return False
    if _der(cert) in roots:
        return True
    if depth > 8:
        return False
    for issuer in pool:
        if issuer.subject != cert.issuer or _der(issuer) == _der(cert) or not _is_ca(issuer):
            continue
        try:
            cert.verify_directly_issued_by(issuer)
        except Exception:
            continue
        if _chains_to_root(issuer, pool, roots, when, depth + 1):
            return True
    return False


def _has_timestamping(cert: x509.Certificate) -> bool:
    try:
        usage = cert.extensions.get_extension_for_class(x509.ExtendedKeyUsage).value
    except x509.ExtensionNotFound:
        return False
    return ExtendedKeyUsageOID.TIME_STAMPING in usage


def _common_name(cert: x509.Certificate) -> str:
    names = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)
    return str(names[0].value) if names else "necunoscut"


def verify_timestamp_token(token_b64: Any, statement: bytes, roots: list[x509.Certificate]) -> TimestampCheck:
    """Amprenta semnată e SHA-256(statement), semnătura CMS e validă, iar semnatarul (cu scopul „timeStamping”) se leagă de o rădăcină."""
    imprint = hashlib.sha256(statement).hexdigest()
    try:
        if not isinstance(token_b64, str):
            raise ValueError("token-ul lipsește")
        der = base64.b64decode(token_b64, validate=False)
        info = _ContentInfo.load(der)
        if info["content_type"].dotted != OID_SIGNED_DATA:
            raise ValueError("Marca de timp nu e un CMS SignedData")
        signed = info["content"].parse(_SignedData)
        encap = signed["encap_content_info"]
        if encap["content_type"].dotted != OID_TST_INFO:
            raise ValueError("Conținutul semnat nu e un TSTInfo (RFC 3161)")
        content = encap["content"]
        if content.native is None:
            raise ValueError("Marca de timp nu conține TSTInfo")
        raw = content.dump()
        if raw[0] == 0xA0:  # eticheta explicită [0] din jurul conținutului
            raw = raw[_ber_length(raw, 1)[1] :]
        econtent, _ = _octet_string(raw)
        tst = tsp.TSTInfo.load(econtent)
        if tst["message_imprint"]["hash_algorithm"]["algorithm"].dotted != OID_SHA256:
            raise ValueError("Marca de timp nu folosește SHA-256")
        signed_imprint = tst["message_imprint"]["hashed_message"].native.hex()
        gen_time: datetime = tst["gen_time"].native
    except (ValueError, TypeError, KeyError, binascii.Error) as err:
        return TimestampCheck(False, problems=[f"Marca de timp nu se poate citi: {err}"])
    except Exception as err:  # asn1crypto aruncă și alte tipuri la DER stricat
        return TimestampCheck(False, problems=[f"Marca de timp nu se poate citi: {err}"])

    problems: list[str] = []
    if signed_imprint != imprint:
        problems.append("Autoritatea de timp a semnat altă amprentă decât cea a registrului publicat")

    signer: x509.Certificate | None = None
    bundled: list[x509.Certificate] = []
    try:
        certs = [c.chosen for c in (signed["certificates"] or []) if c.name == "certificate"]
        bundled = [x509.load_der_x509_certificate(c.dump()) for c in certs]
        if len(signed["signer_infos"]) == 0:
            raise ValueError("marca nu are nicio semnătură")
        info0 = signed["signer_infos"][0]
        signer = x509.load_der_x509_certificate(_find_signer(info0, certs).dump())
        digest_name = info0["digest_algorithm"]["algorithm"].native
        attrs = info0["signed_attrs"]
        if attrs.native:
            by_type = {a["type"].native: a["values"] for a in attrs}
            content_type = by_type.get("content_type")
            if content_type is None or content_type[0].dotted != OID_TST_INFO:
                problems.append("Atributul semnat content-type nu e TSTInfo")
            digest = by_type.get("message_digest")
            if digest is None or digest[0].native != hashlib.new(digest_name, econtent).digest():
                problems.append("Atributul semnat message-digest nu corespunde conținutului")
            data = b"\x31" + attrs.dump()[1:]
        else:
            data = econtent
        _verify_signature(signer.public_key(), info0["signature"].native, data, info0["signature_algorithm"], digest_name)
    except InvalidSignature:
        problems.append("Semnătura autorității de timp nu e validă")
    except Exception as err:
        problems.append(f"Semnătura autorității de timp nu trece: {err}")

    if signer is not None:
        root_ders = {_der(r) for r in roots}
        if not _chains_to_root(signer, bundled + list(roots), root_ders, gen_time):
            problems.append("Certificatul autorității de timp nu se leagă de o rădăcină de încredere")
        if not _has_timestamping(signer):
            problems.append("Certificatul care a semnat nu are scopul „timeStamping”")

    details: list[str] = []
    tsa = _common_name(signer) if signer is not None else None
    if not problems:
        when = gen_time.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        details.append(f"Semnată de autoritatea de timp {tsa} la {when}; certificatul ei se leagă de o rădăcină de încredere")
        details.append("Amprenta semnată e exact cea a registrului publicat la închidere")
    return TimestampCheck(not problems, details, problems, gen_time, tsa)


def timestamp_verifier(roots: list[x509.Certificate]):
    """Verificarea folosită de pasul mărcii de timp: semnătura și ora publicată = ora semnată."""

    def check(timestamp: dict[str, Any], statement: bytes) -> TimestampCheck:
        result = verify_timestamp_token(timestamp.get("token"), statement, roots)
        if result.gen_time is not None and datetime_ms(result.gen_time) != parse_date_ms(timestamp.get("genTime")):
            result.problems.append("Ora publicată diferă de cea semnată de autoritatea de timp")
            result.ok = False
        return result

    return check
