"""Compare independent local Storage byte trees against a captured project inventory.

Each base contains <project-ref>/<bucket>/<exact object path>. Both bases must
be private, read-only, stable exports. This command reads files; it never writes
to a mirror or connects to a database. Only aggregate results are printed.
"""

import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
from uuid import UUID


class VerificationError(ValueError):
    """A diagnostic safe to include in aggregate evidence."""


def require(condition, diagnostic):
    if not condition:
        raise VerificationError(diagnostic)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load_inventory(evidence, company, checksum_manifest_hash):
    sums = (evidence / "SHA256SUMS").read_bytes()
    require(digest(sums) == checksum_manifest_hash, "Evidence manifest checksum differs")
    checksums = {}
    for line in sums.decode().splitlines():
        fingerprint, name = line.split("  ", 1)
        require(name not in checksums, "Duplicate evidence filename")
        checksums[name] = fingerprint

    def verified_json(name):
        payload = (evidence / name).read_bytes()
        require(digest(payload) == checksums.get(name), "Evidence checksum differs")
        return json.loads(payload)

    projects = verified_json("projects.json")
    ref = projects[company]["project_ref"]
    require(re.fullmatch("[a-z]{20}", ref), "Invalid project reference")
    require(sum(item["project_ref"] == ref for item in projects.values()) == 1,
            "Ambiguous project reference")
    bucket_counts = {}
    buckets = verified_json(f"{ref}-catalog.json").get("bucket", {})
    for bucket, description in buckets.items():
        require(bucket and bucket not in (".", "..") and "/" not in bucket, "Invalid bucket")
        public, count = description.split("/")
        require(public in ("t", "f") and re.fullmatch("[0-9]+", count), "Invalid bucket inventory")
        bucket_counts[bucket] = int(count)

    objects = {}
    object_ids = set()
    actual = Counter()
    for obj in verified_json("file-map.json"):
        if obj["project"] != ref:
            continue
        bucket = obj["bucket"]
        path_hash = obj["path_sha256"]
        key = (bucket, path_hash)
        size = str(obj["metadata_bytes"])
        content = obj["content_sha256"]
        require(bucket in buckets and re.fullmatch("[0-9a-f]{64}", path_hash), "Unknown object binding")
        require(re.fullmatch("[0-9]+", size), "Unknown object size")
        require(content is None or re.fullmatch("[0-9a-f]{64}", content), "Invalid object checksum")
        try:
            object_id = UUID(obj["object_id"])
        except (TypeError, ValueError) as error:
            raise VerificationError("Invalid object identifier") from error
        require(object_id not in object_ids and key not in objects, "Duplicate object binding")
        object_ids.add(object_id)
        objects[key] = (int(size), content)
        actual[bucket] += 1
    require(all(actual[bucket] == count for bucket, count in bucket_counts.items()),
            "Per-bucket counts differ")
    require(len(objects) == projects[company]["storage_objects"] and
            len(buckets) == projects[company]["buckets"], "Project inventory count differs")
    return ref, bucket_counts, objects


def revision(status):
    return (status.st_dev, status.st_ino, status.st_size, status.st_mtime_ns, status.st_ctime_ns)


def read_mirror(root, bucket_counts, objects):
    require(not root.is_symlink() and root.is_dir(), "Project mirror unavailable")
    require(set(os.listdir(root)) == set(bucket_counts), "Bucket listing incomplete or unexpected")
    found = {}
    inodes = set()
    for bucket in bucket_counts:
        bucket_root = root / bucket
        require(not bucket_root.is_symlink() and bucket_root.is_dir(), "Bucket is not a physical directory")
        for directory, subdirs, filenames, dir_fd in os.fwalk(bucket_root, follow_symlinks=False,
                                                              onerror=raise_walk_error):
            for name in subdirs:
                require(stat.S_ISDIR(os.stat(name, dir_fd=dir_fd, follow_symlinks=False).st_mode),
                        "Non-directory entry in bucket tree")
            for name in filenames:
                raw = (Path(directory) / name).relative_to(bucket_root).as_posix().encode("utf-8")
                key = (bucket, digest(raw))
                require(key in objects and key not in found, "Unlisted or duplicate object path")
                expected_size, expected_hash = objects[key]
                status = os.stat(name, dir_fd=dir_fd, follow_symlinks=False)
                require(stat.S_ISREG(status.st_mode), "Non-regular object")
                require(status.st_size == expected_size, "Object size differs")
                with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=dir_fd),
                               "rb") as stream:
                    require(revision(status) == revision(os.fstat(stream.fileno())), "Object changed before read")
                    hashed = hashlib.sha256()
                    byte_count = 0
                    while chunk := stream.read(1024 * 1024):
                        byte_count += len(chunk)
                        hashed.update(chunk)
                    require(revision(status) == revision(os.fstat(stream.fileno())) and
                            revision(status) == revision(os.stat(name, dir_fd=dir_fd, follow_symlinks=False)),
                            "Object changed during read")
                fingerprint = hashed.hexdigest()
                require(byte_count == expected_size, "Incomplete byte stream")
                require(expected_hash is None or fingerprint == expected_hash, "Captured content checksum differs")
                found[key] = fingerprint
                inodes.add((status.st_dev, status.st_ino))
    require(found.keys() == objects.keys(), "Missing expected objects")
    return found, inodes


def raise_walk_error(error):
    raise VerificationError("Bucket listing unreadable") from error


def verify(evidence, company, checksum_manifest_hash, captured_base, restored_base):
    ref, buckets, objects = load_inventory(evidence, company, checksum_manifest_hash)
    result = {"company": company, "project": ref, "catalog_objects": len(objects),
              "catalog_buckets": len(buckets), "catalog_bytes": sum(size for size, _ in objects.values()),
              "catalog_content_checksums": sum(value is not None for _, value in objects.values()),
              "verified_objects": 0, "verified_bytes": 0, "verification": "metadata_only"}
    if captured_base is None and restored_base is None:
        return result
    require(captured_base is not None and restored_base is not None, "Both local byte trees are required")
    a = captured_base.resolve() / ref
    b = restored_base.resolve() / ref
    require(a != b and a not in b.parents and b not in a.parents, "Mirrors must be independent")
    require(not a.is_symlink() and not b.is_symlink() and a.is_dir() and b.is_dir(), "Project mirror unavailable")
    require(not a.samefile(b), "Mirrors share the same project directory")
    captured, original_files = read_mirror(a, buckets, objects)
    restored, restored_files = read_mirror(b, buckets, objects)
    require(original_files.isdisjoint(restored_files), "Mirrors share underlying files")
    require(captured == restored, "Restored bytes differ from capture")
    result.update(verified_objects=len(restored), verified_bytes=result["catalog_bytes"],
                  verification="local_byte_trees_match_catalog")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("company", choices=("alislah", "thawabet", "srp", "mahmuda", "ayman"))
    parser.add_argument("--manifest-sha256", required=True, help="Expected SHA-256 of the evidence SHA256SUMS")
    parser.add_argument("--captured-base", type=Path)
    parser.add_argument("--restored-base", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(verify(args.evidence, args.company, args.manifest_sha256,
                                args.captured_base, args.restored_base), sort_keys=True))
    except VerificationError as issue:
        sys.exit(str(issue))
    except (OSError, UnicodeError, ValueError, TypeError, KeyError, AttributeError):
        sys.exit("Evidence or mirror could not be decoded or read")
