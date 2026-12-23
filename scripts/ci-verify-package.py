"""Verify source archive against internal manifest; never extract to disk."""
import hashlib
import json
import pathlib
import sys
import zipfile

archive = pathlib.Path(sys.argv[1])
with zipfile.ZipFile(archive) as z:
    names = z.namelist()
    assert len(names) == len(set(names)), "duplicate ZIP members"
    manifest = json.loads(z.read("PACKAGE-MANIFEST.json"))
    entries = manifest["files"]
    declared = {entry["path"]: entry["sha256"] for entry in entries}
    assert len(entries) == len(declared), "duplicate manifest members"
    assert set(names) == set(declared) | {"PACKAGE-MANIFEST.json"}, "manifest mismatch"
    assert {"server.mjs", "package.json", "README.md"} <= set(declared), "missing required files"
    forbidden = {"runtime", "private", "data", "imports", "exports", "backups", "documents", "node_modules", ".git"}
    for name, digest in declared.items():
        path = pathlib.PurePosixPath(name)
        assert not path.is_absolute() and "\\" not in name and ".." not in path.parts
        assert not (set(path.parts) & forbidden) and not any(p.startswith(".env") for p in path.parts)
        assert path.suffix not in {".pem", ".key", ".sqlite", ".db", ".log", ".pdf", ".docx", ".xlsx"}
        assert hashlib.sha256(z.read(name)).hexdigest() == digest, f"checksum mismatch: {name}"
    print(f"Archive source vérifiée : {len(declared)} fichiers.")
