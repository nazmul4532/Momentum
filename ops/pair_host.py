"""Create a Windows-user-protected signer once. Output only the public verifier."""
import base64
import os
from pathlib import Path

import win32crypt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def enroll():
    path = Path(os.environ["LOCALAPPDATA"]) / "MomentumRelay" / "signer.dpapi"
    purpose = b"momentum-host-v2"
    if not path.exists():
        key = ec.generate_private_key(ec.SECP256R1())
        raw = key.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8,
                                serialization.NoEncryption())
        blob = win32crypt.CryptProtectData(raw, "Momentum host", purpose, None, None, 1)
        with path.open("xb") as output:
            output.write(blob)
    private = win32crypt.CryptUnprotectData(path.read_bytes(), purpose, None, None, 1)[1]
    key = serialization.load_der_private_key(private, password=None)
    public = key.public_key().public_bytes(serialization.Encoding.X962,
                                          serialization.PublicFormat.UncompressedPoint)
    return base64.b64encode(public).decode("ascii")


if __name__ == "__main__":
    print(enroll())
