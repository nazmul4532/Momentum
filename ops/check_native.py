"""Release gate for Python, cryptography and their bundled native libraries."""

import hashlib
import re
import ssl
import sys
from pathlib import Path

from cryptography.hazmat.backends.openssl.backend import backend
from cryptography.hazmat.bindings import _rust

# Only this reviewed maintenance snapshot is allowed ahead of the stable release.
SNAPSHOT = {
    "libcrypto-3-x64.dll": "770E46E836702444050207BAA6E630AF691B6ABDE0F0FCB2B764D347D4C6E8F8",
    "libssl-3-x64.dll": "93BDE38DE97FF985CD648807D0FC266B101E1DC5E14978CB31F27A86CC77FCB9",
    "_rust.pyd": "02DC1FF91E3586F9662FBBD27477600DD50F73BA7D263D95EAD47D61110C7ED8",
}


def check():
    versions = [ssl.OPENSSL_VERSION.strip(), backend.openssl_version_text().strip()]
    print("Python and cryptography:", *versions)
    paths = [Path(_rust.__file__)]
    paths.extend(
        p
        for p in (Path(sys.base_prefix) / "DLLs").glob("lib*.dll")
        if p.name.startswith(("libssl-", "libcrypto-"))
    )
    expected = {p.name.lower(): p.read_bytes() for p in paths}
    if versions == ["OpenSSL 3.5.11-dev"] * 2:
        if {
            k: hashlib.sha256(v).hexdigest().upper() for k, v in expected.items()
        } != SNAPSHOT:
            raise SystemExit("Unverified OpenSSL maintenance build")
    else:
        for version in versions:
            match = re.match(r"OpenSSL (\d+\.\d+)\.(\d+)(?: |$)", version)
            minimum = {"3.5": 11, "4.1": 2}
            if (
                not match
                or match[1] not in minimum
                or int(match[2]) < minimum[match[1]]
            ):
                raise SystemExit("Update or review the OpenSSL build before packaging")
    for archive in sys.argv[1:]:
        from PyInstaller.archive.readers import CArchiveReader

        bundle = CArchiveReader(archive)
        found = set()
        for name in bundle.toc:
            leaf = Path(name).name.lower()
            if leaf.startswith(("libcrypto-", "libssl-", "_rust.")) and leaf.endswith(
                (".dll", ".pyd")
            ):
                if leaf not in expected or bundle.extract(name) != expected[leaf]:
                    raise SystemExit(f"Unexpected native binary in {archive}: {name}")
                found.add(leaf)
        if found != set(expected):
            raise SystemExit(
                f"Missing verified dependencies in {archive}: {set(expected)-found}"
            )
        print("Verified native dependencies in", archive)


if __name__ == "__main__":
    check()
