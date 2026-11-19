"""Fingerprint the ProbashLink website source and its reviewed release dependencies."""
import argparse
import hashlib
import json
import os
import re
import stat
import sys
from collections import Counter, defaultdict
from pathlib import Path


FORMAT = "probashlink-source-candidate/v1"
SOURCE = {".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css",
          ".scss", ".sass", ".mdx", ".html", ".wasm", ".txt", ".svg", ".ico", ".ttf",
          ".otf", ".woff", ".woff2", ".png", ".jpg", ".jpeg", ".webp", ".avif"}
STATIC = SOURCE | {".xml", ".md", ".webmanifest", ".gif"}
ENGINEERING = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".py", ".sh", ".json", ".sql",
               ".md", ".toml", ".yml", ".yaml", ".txt"}
WEBSITE_DIRS = ("src", "hooks", "types", "public")
ENGINEERING_DIRS = ("supabase", "scripts", "tests")
CONTROL_NAMES = {
    ".gitignore", ".vercelignore", ".nvmrc", ".node-version", "package.json", "package-lock.json",
    "npm-shrinkwrap.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "yarn.lock", "bun.lock",
    "bun.lockb", "tsconfig.json", "jsconfig.json", "next-env.d.ts", "vercel.json",
}
CONTROL_PATTERN = re.compile(r"^(?:(?:next|eslint|postcss|tailwind|capacitor|vitest|jest|playwright|"
                             r"babel)\.config|(?:middleware|instrumentation|proxy))\.[cm]?[jt]s$")
RUNTIME_DIRS = {"node_modules", ".next", ".temp", ".turbo", ".vercel", ".git", "__pycache__",
                "coverage", "dist", "build", ".pytest_cache", ".cache"}
PRIVATE_DIRS = {"private", "_private", "backups", "secrets", "customer-data", "passenger-data"}
PRIVATE_EXTENSIONS = {".jks", ".keystore", ".p12", ".pem", ".pfx", ".p8", ".key", ".crt", ".cer",
                      ".der", ".private", ".db", ".sqlite", ".bak", ".dump", ".log", ".env"}
PRIVATE_NAME = re.compile(r"(?:\.env(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|"
                          r"\.netrc|\.npmrc|\.pypirc|(?:service[-_]?account|credentials)[^/]*\.json)$",
                          re.IGNORECASE)
PUBLIC_DOCUMENTS = {".pdf", ".csv", ".doc", ".docx", ".xlsx", ".xls", ".txtdata"}
PUBLIC_PACKAGES = {".apk", ".aab", ".ipa", ".zip", ".gz", ".tar"}


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf8")


def sha(value):
    return hashlib.sha256(value).hexdigest()


def classify(rel):
    """Return a release group, '-' plus an exclusion class, or raise for unreviewed inputs."""
    folders, base, ext = rel.parts[:-1], rel.name, rel.suffix.lower()
    if ext in PRIVATE_EXTENSIONS or PRIVATE_NAME.fullmatch(base):
        return "-private"
    if base.startswith(".") and base not in CONTROL_NAMES:
        return "-hidden-or-runtime"
    if not folders:
        return "website-config-and-locks" if base in CONTROL_NAMES or CONTROL_PATTERN.fullmatch(base) else "-outside"
    top = folders[0]
    if top == "public":
        if "downloads" in folders or ext in PUBLIC_PACKAGES:
            return "-distributed-package"
        if len(folders) > 1 and folders[1] in {"uploads", "documents", "trip-samples", "receipts", "passengers", "exports", "proofs"}:
            return "-document-material"
        if ext in PUBLIC_DOCUMENTS:
            return "-document-material"
        if ext in STATIC:
            return "website-public"
    elif top in WEBSITE_DIRS and ext in SOURCE:
        return "website-source"
    elif top in ENGINEERING_DIRS and ext in ENGINEERING:
        if top == "supabase":
            if len(folders) > 1 and folders[1] == "functions":
                return "edge-functions"
            return "database-and-manifests"
        return top
    if ext in {".pyc", ".tsbuildinfo", ".map"} or base == "Thumbs.db":
        return "-hidden-or-runtime"
    raise ValueError("A file type inside the release scope requires privacy and inclusion review")


def fingerprint(root, rel):
    fd = os.open(root / rel, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError("A nonregular input requires review")
        value = hashlib.file_digest(stream, "sha256").hexdigest()
        after = os.fstat(stream.fileno())
        current = (root / rel).lstat()
    def identity(s):
        return s.st_dev, s.st_ino, s.st_mode, s.st_size, s.st_mtime_ns, s.st_ctime_ns
    if identity(before) != identity(after) or identity(after) != identity(current):
        raise ValueError("Source changed during capture; repeat when the candidate is frozen")
    return {"path": rel.as_posix(), "size": current.st_size, "sha256": value,
            "executable": bool(stat.S_IMODE(current.st_mode) & 0o111)}


def manifest(root):
    root = root.resolve(strict=True)
    if not (root / "package.json").is_file() or not (root / "src").is_dir():
        raise ValueError("Expected website checkout")
    entries = []
    excluded = Counter()

    def inspect(rel):
        group = classify(rel)
        if group.startswith("-"):
            if group != "-outside":
                excluded[group[1:]] += 1
            return
        if (root / rel).is_symlink():
            raise ValueError("Release-scope symlinks require explicit review")
        record = fingerprint(root, rel)
        entries.append({"group": group, **record})

    def walk(rel):
        folder = root / rel
        if folder.is_symlink():
            raise ValueError("Release-scope directory symlink requires explicit review")
        for child in folder.iterdir():
            part = rel / child.name
            published_bundle = rel.parts[0] == "public" and child.name in {"dist", "build"}
            if (child.name in RUNTIME_DIRS and not published_bundle) or child.name == ".DS_Store":
                continue
            if child.name in PRIVATE_DIRS or child.name.lower().startswith(".env"):
                continue
            if child.name.startswith(".") and child.is_dir():
                continue
            if child.is_symlink() and child.is_dir():
                raise ValueError("Release-scope directory symlink requires explicit review")
            if child.is_dir():
                walk(part)
            else:
                inspect(part)

    for child in root.iterdir():
        if child.name in WEBSITE_DIRS + ENGINEERING_DIRS:
            if not child.is_dir():
                raise ValueError("Release-scope directory missing or invalid")
            walk(Path(child.name))
        elif child.name in CONTROL_NAMES or CONTROL_PATTERN.fullmatch(child.name):
            inspect(Path(child.name))
    entries.sort(key=lambda row: row["path"])
    core = {"format": FORMAT, "files": entries}
    grouped = defaultdict(list)
    for row in entries:
        grouped[row["group"]].append(row)
    return {**core, "candidateSha256": sha(encoded(core)), "fileCount": len(entries),
            "totalBytes": sum(r["size"] for r in entries),
            "groups": {name: {"files": len(rows), "sha256": sha(encoded(rows))}
                       for name, rows in sorted(grouped.items())},
            "excludedScopeFiles": dict(sorted(excluded.items()))}


def compare(saved, current, expected_hash=None):
    if (saved.get("format") != FORMAT or not isinstance(saved.get("files"), list)
            or saved.get("candidateSha256") != sha(encoded({"format": FORMAT, "files": saved["files"]}))):
        raise ValueError("Stored candidate format or fingerprint is invalid")
    old = {row["path"]: row for row in saved["files"]}
    new = {row["path"]: row for row in current["files"]}
    if len(old) != len(saved["files"]):
        raise ValueError("Stored candidate has duplicate paths")
    pinned = expected_hash is None or saved["candidateSha256"] == expected_hash
    return {"matches": pinned and current["candidateSha256"] == saved["candidateSha256"],
            "expectedSha256": expected_hash,
            "savedSha256": saved["candidateSha256"], "currentSha256": current["candidateSha256"],
            "added": len(new.keys() - old.keys()), "removed": len(old.keys() - new.keys()),
            "changed": sum(old[p] != new[p] for p in old.keys() & new.keys())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--verify", type=Path, metavar="MANIFEST",
                        help="re-read the source and report aggregate differences; mismatch exits 2")
    parser.add_argument("--expect-sha256", metavar="APPROVED_SHA256",
                        help="also check the reference against an independently recorded approval digest")
    args = parser.parse_args()
    if args.expect_sha256 and (not args.verify or not re.fullmatch("[0-9a-f]{64}", args.expect_sha256)):
        parser.error("--expect-sha256 requires --verify and a 64-character lowercase hex digest")
    try:
        result = manifest(args.root)
        if args.verify:
            result = compare(json.loads(args.verify.read_bytes()), result, args.expect_sha256)
        print(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2))
        return 0 if result.get("matches", True) else 2
    except (OSError, ValueError, KeyError, TypeError):
        print("Candidate incomplete: check input scope, readability, file types, symlinks, drift and manifest format.",
              file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
