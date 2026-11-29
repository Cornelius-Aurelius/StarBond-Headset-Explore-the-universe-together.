"""Verify a StarBond v1 archive and print its observations as JSON.

Usage: python3 read_archive.py starbond-archive.json > observations.json
The result contains private data, including any original media as Base64.
"""
import argparse
import hashlib
import hmac
import json
from pathlib import Path


def read_archive(path):
    envelope = json.loads(path.read_text(encoding="utf-8"))
    payload = envelope["payload"]
    checksum = envelope["checksum"]
    actual = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    if checksum["algorithm"] != "SHA-256" or not hmac.compare_digest(actual, checksum["hex"]):
        raise ValueError("Archive checksum mismatch.")
    archive = json.loads(payload)
    if archive["format"] != "starbond.archive" or archive["version"] != 1:
        raise ValueError("Unsupported archive format or version.")
    if not isinstance(archive["records"], list) or not all(isinstance(record, dict) for record in archive["records"]):
        raise ValueError("Invalid observation list.")
    return archive


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    try:
        archive = read_archive(args.archive)
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        parser.exit(1, f"{error}\n")
    print(json.dumps(archive, indent=2))


if __name__ == "__main__":
    main()
