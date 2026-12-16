import base64, hashlib, hmac, json, os, time
from app.core.config import settings

_ITERATIONS = 310_000

def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITERATIONS)
    return f"pbkdf2_sha256${_ITERATIONS}${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(digest).decode()}"

def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt_b64, digest_b64 = stored.split("$", 3)
        if scheme != "pbkdf2_sha256": return False
        salt = base64.urlsafe_b64decode(salt_b64.encode())
        expected = base64.urlsafe_b64decode(digest_b64.encode())
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False

def create_access_token(subject: str, role: str, hospital_id: str, token_version: int = 0) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": subject,
        "role": role,
        "hospital_id": hospital_id,
        "token_version": token_version,
        "iat": int(time.time()),
        "exp": int(time.time()) + settings.access_token_minutes * 60,
    }
    encode = lambda obj: base64.urlsafe_b64encode(json.dumps(obj, separators=(",", ":")).encode()).rstrip(b"=").decode()
    body = f"{encode(header)}.{encode(payload)}"
    signature = hmac.new(settings.secret_key.encode(), body.encode(), hashlib.sha256).digest()
    return f"{body}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"

def decode_access_token(token: str) -> dict:
    try:
        head, payload, signature = token.split(".")
        body = f"{head}.{payload}"
        expected = base64.urlsafe_b64encode(hmac.new(settings.secret_key.encode(), body.encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
        if not hmac.compare_digest(signature, expected): raise ValueError("bad signature")
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if int(data["exp"]) < int(time.time()): raise ValueError("expired")
        return data
    except Exception as exc:
        raise ValueError("Invalid or expired token") from exc


def generate_mfa_secret() -> str:
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    return "".join(alphabet[b % len(alphabet)] for b in os.urandom(32))


def verify_totp(secret: str, code: str) -> bool:
    if not secret or not code.isdigit():
        return False
    secret = secret.upper()
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    try:
        raw = bytearray()
        bits = ""
        for char in secret:
            if char not in alphabet:
                return False
            bits += format(alphabet.index(char), "05b")
        for index in range(0, len(bits) - 4, 8):
            raw.append(int(bits[index:index + 8], 2))
    except (ValueError, IndexError):
        return False

    counter = int(time.time()) // 30
    for offset in (-1, 0, 1):
        counter_bytes = (counter + offset).to_bytes(8, "big")
        digest = hmac.new(bytes(raw), counter_bytes, hashlib.sha1).digest()
        dynamic = digest[-1] & 0x0f
        binary = int.from_bytes(digest[dynamic:dynamic + 4], "big") & 0x7fffffff
        if hmac.compare_digest(f"{binary % 1_000_000:06d}", code):
            return True
    return False
