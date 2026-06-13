import os
import time
import logging
from fastapi import HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import httpx
from jose import jwt

logger = logging.getLogger(__name__)
security = HTTPBearer()

# Cache for public keys
_public_keys = {}
_public_keys_expiry = 0


def initialize_firebase():
    """No-op when verifying tokens manually using Google's public certificates."""
    project_id = os.getenv("FIREBASE_PROJECT_ID")
    if not project_id:
        raise ValueError("FIREBASE_PROJECT_ID not set")
    logger.info(f"Firebase auth helper ready for project: {project_id}")


def get_public_keys():
    global _public_keys, _public_keys_expiry
    now = time.time()
    if not _public_keys or now > _public_keys_expiry:
        try:
            logger.info("Fetching Google Firebase public certificates...")
            resp = httpx.get("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com")
            resp.raise_for_status()
            _public_keys = resp.json()
            
            # Extract max-age from Cache-Control header, default to 3600 seconds
            cache_control = resp.headers.get("cache-control", "")
            max_age = 3600
            for part in cache_control.split(","):
                if "max-age" in part:
                    try:
                        max_age = int(part.split("=")[1].strip())
                    except Exception:
                        pass
            _public_keys_expiry = now + max_age
        except Exception as e:
            logger.error(f"Failed to fetch Firebase public certificates: {e}")
            if not _public_keys:
                raise e
    return _public_keys


async def verify_firebase_token(
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> dict:
    """
    FastAPI dependency. Use as: user = Depends(verify_firebase_token)
    Returns decoded Firebase token dict with uid, email, etc.
    Raises 401 if token is invalid or missing.
    """
    project_id = os.getenv("FIREBASE_PROJECT_ID")
    if not project_id:
        raise HTTPException(status_code=500, detail="FIREBASE_PROJECT_ID environment variable not set")

    token = credentials.credentials
    try:
        # 1. Get the kid from the unverified header
        try:
            header = jwt.get_unverified_header(token)
        except Exception as e:
            raise ValueError(f"Invalid token format: {e}")
            
        kid = header.get("kid")
        if not kid:
            raise ValueError("Token header missing 'kid'")
            
        # 2. Get the public keys
        keys = get_public_keys()
        if kid not in keys:
            # If kid is not found, force refresh public keys once
            global _public_keys_expiry
            _public_keys_expiry = 0
            keys = get_public_keys()
            if kid not in keys:
                raise ValueError(f"Unknown Key ID (kid): {kid}")
                
        # 3. Decode and verify signature
        cert_pem = keys[kid]
        decoded = jwt.decode(
            token,
            cert_pem,
            algorithms=["RS256"],
            audience=project_id,
            issuer=f"https://securetoken.google.com/{project_id}"
        )
        # firebase_admin.auth.verify_id_token() returns 'uid' as an alias
        # for the standard JWT 'sub' claim. Inject it so all downstream
        # code that does user["uid"] keeps working.
        if "uid" not in decoded and "sub" in decoded:
            decoded["uid"] = decoded["sub"]
        return decoded

    except Exception as e:
        logger.warning(f"Firebase token verification failed: {e}")
        raise HTTPException(status_code=401, detail=f"Invalid or expired auth token: {e}")
