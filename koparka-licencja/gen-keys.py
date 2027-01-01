# Generuje parę kluczy Ed25519 (dla osób, które mają Pythona, a nie mają Node.js).
# Wymaga:  pip install cryptography      Uruchom:  python gen-keys.py
import base64
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization as s
k = Ed25519PrivateKey.generate()
pub = k.public_key().public_bytes(s.Encoding.DER, s.PublicFormat.SubjectPublicKeyInfo)
prv = k.private_bytes(s.Encoding.DER, s.PrivateFormat.PKCS8, s.NoEncryption())
print("KLUCZ PUBLICZNY (wklej do LicenseCheck.java -> PUBLIC_KEY_B64):\n" + base64.b64encode(pub).decode())
print("\nKLUCZ PRYWATNY (wklej TYLKO do sekretu PRIVATE_KEY w Cloudflare, nikomu nie pokazuj):\n" + base64.b64encode(prv).decode())
