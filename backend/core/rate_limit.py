import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request, status
from core.config import settings


class InMemoryRateLimiter:
    """
    Sliding-window rate limiter per client IP for authentication endpoints.
    Compatible with serverless warm containers.
    """
    def __init__(self, max_requests: int = 20, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.time()
        window_start = now - self.window_seconds
        dq = self._hits[key]
        while dq and dq[0] < window_start:
            dq.popleft()
        if len(dq) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many authentication attempts. Please wait 60 seconds and try again.",
            )
        dq.append(now)


auth_rate_limiter = InMemoryRateLimiter(max_requests=settings.AUTH_RATE_LIMIT_PER_MINUTE, window_seconds=60)


def enforce_auth_rate_limit(request: Request) -> None:
    forwarded = request.headers.get("x-forwarded-for")
    client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    auth_rate_limiter.check(f"auth:{client_ip}")
