"""Custom Django PasswordHasher compatible with Node.js crypto.scryptSync legacy hashes."""
import hashlib
import hmac
import secrets
from django.contrib.auth.hashers import BasePasswordHasher, mask_hash


class SwanexaScryptPasswordHasher(BasePasswordHasher):
    """
    Verifies legacy Express `auth_users.json` password hashes formatted as:
        scrypt_legacy$<salt_hex>$<hash_hex>
    Matches Node.js `crypto.scryptSync(password, saltHex, 64)` (`N=16384, r=8, p=1, dklen=64`)
    so existing production users authenticate immediately without password resets, and
    Django automatically upgrades them to PBKDF2 upon successful login.
    """

    algorithm = "scrypt_legacy"

    def salt(self) -> str:
        return secrets.token_hex(16)

    def encode(self, password: str, salt: str) -> str:
        assert password is not None
        assert salt and "$" not in salt
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64,
        ).hex()
        return f"{self.algorithm}${salt}${derived}"

    def decode(self, encoded: str) -> dict:
        algorithm, salt, hash_hex = encoded.split("$", 2)
        assert algorithm == self.algorithm
        return {"algorithm": algorithm, "salt": salt, "hash": hash_hex}

    def verify(self, password: str, encoded: str) -> bool:
        try:
            decoded = self.decode(encoded)
            recomputed = self.encode(password, decoded["salt"])
            return hmac.compare_digest(recomputed, encoded)
        except Exception:
            return False

    def safe_summary(self, encoded: str) -> dict:
        decoded = self.decode(encoded)
        return {
            "algorithm": decoded["algorithm"],
            "salt": mask_hash(decoded["salt"]),
            "hash": mask_hash(decoded["hash"]),
        }
