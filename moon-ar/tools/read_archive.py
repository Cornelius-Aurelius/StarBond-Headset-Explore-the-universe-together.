"""Offline StarBond reader. Use --media-dir to recover original attachment bytes.
Use --convert OUTPUT.sbar on a computer to recover a large legacy JSON export.
Legacy conversion requires RAM for the JSON envelope and its decoded payload.
"""
import argparse
import base64
import hashlib
import json
import os
import struct
import tempfile
from pathlib import Path

MAGIC = b"SBAR2\n"
BLOCK = 1024 * 1024
MAX_MANIFEST = 16 * BLOCK


def read_legacy(path):
    envelope = json.loads(path.read_text(encoding="utf-8"))
    payload = envelope["payload"].encode("utf-8")
    if envelope["checksum"] != {"algorithm": "SHA-256", "hex": hashlib.sha256(payload).hexdigest()}:
        raise ValueError("Legacy checksum mismatch")
    data = json.loads(payload)
    if data["version"] != 1 or data["format"] != "starbond.archive":
        raise ValueError("Unknown legacy format")
    return data


def convert(data, dest):
    with tempfile.TemporaryFile() as media:
        for record in data["records"]:
            for item in record["media"]:
                raw = base64.b64decode(item.pop("base64"), validate=True)
                item.update(size=len(raw), hashes=[hashlib.sha256(raw[i:i+BLOCK]).hexdigest()
                            for i in range(0, len(raw), BLOCK)])
                media.write(raw)
        data["version"] = 2
        manifest = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        if len(manifest) > MAX_MANIFEST:
            raise ValueError("Metadata exceeds reader limit")
        with dest.open("xb") as output:
            try:
                output.write(MAGIC + struct.pack(">I", len(manifest)) + hashlib.sha256(manifest).digest() + manifest)
                media.seek(0)
                while block := media.read(BLOCK):
                    output.write(block)
                output.flush()
                os.fsync(output.fileno())
            except BaseException:
                dest.unlink()
                raise


def read_v2(path, directory=None):
    with path.open("rb") as source:
        if source.read(6) != MAGIC:
            raise ValueError("Invalid signature")
        n, = struct.unpack(">I", source.read(4))
        if n > MAX_MANIFEST:
            raise ValueError("Oversized metadata")
        checksum, raw = source.read(32), source.read(n)
        if len(raw) != n or hashlib.sha256(raw).digest() != checksum:
            raise ValueError("Manifest checksum mismatch")
        data = json.loads(raw)
        if data["format"] != "starbond.archive" or data["version"] != 2:
            raise ValueError("Unknown archive format")
        seen = set()
        for i, record in enumerate(data["records"]):
            if record["id"] in seen:
                raise ValueError("Duplicate ID")
            seen.add(record["id"])
            for j, part in enumerate(record["media"]):
                left = part["size"]
                if left < 0 or len(part["hashes"]) != (left+BLOCK-1)//BLOCK:
                    raise ValueError("Invalid attachment length")
                output = (directory / f"{i+1}-{j+1}.media").open("xb") if directory else None
                try:
                    for expected in part["hashes"]:
                        count = min(BLOCK, left)
                        block = source.read(count)
                        if len(block) != count or hashlib.sha256(block).hexdigest() != expected:
                            raise ValueError("Missing or damaged attachment")
                        left -= count
                        if output:
                            output.write(block)
                finally:
                    if output:
                        output.close()
        if source.read(1):
            raise ValueError("Unexpected trailing data")
        return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--convert", type=Path)
    options.add_argument("--media-dir", type=Path)
    args = parser.parse_args()
    try:
        with args.archive.open("rb") as f:
            v2 = f.read(6) == MAGIC
        if v2:
            if args.convert:
                raise ValueError("Already version 2")
            # Verify first, extract into a new private directory only after verification.
            data = read_v2(args.archive)
            if args.media_dir:
                args.media_dir.mkdir(mode=0o700)
                read_v2(args.archive, args.media_dir)
        else:
            data = read_legacy(args.archive)
            if args.media_dir:
                raise ValueError("Convert the legacy file before extracting media")
            if args.convert:
                convert(data, args.convert)
                read_v2(args.convert)
                return
        print(json.dumps(data, indent=2))
    except (OSError, ValueError, TypeError, KeyError, struct.error) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
