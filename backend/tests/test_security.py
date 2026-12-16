from app.core.security import hash_password, verify_password, create_access_token, decode_access_token

def test_password_hashing():
    encoded = hash_password("correct-horse-battery")
    assert verify_password("correct-horse-battery", encoded)
    assert not verify_password("wrong-password", encoded)

def test_token_roundtrip():
    token = create_access_token("staff-1", "doctor", "hospital-1")
    payload = decode_access_token(token)
    assert payload["sub"] == "staff-1"
    assert payload["role"] == "doctor"
