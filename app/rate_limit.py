import time
from collections import defaultdict, deque
from typing import Dict, Deque, Optional
from fastapi import HTTPException, Request, status


class RateLimiter:
    """
    Lightweight in-memory sliding-window rate limiter dependency.
    Keys requests by client IP (respecting X-Forwarded-For behind reverse proxies)
    and optional route scope.
    """

    def __init__(self, max_requests: int, window_seconds: int, scope: str = "default"):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.scope = scope
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        ip = forwarded or (request.client.host if request.client else "unknown")
        return f"{self.scope}:{ip}"

    async def __call__(self, request: Request) -> None:
        now = time.monotonic()
        key = self._client_key(request)
        bucket = self._hits[key]
        cutoff = now - self.window_seconds

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, int(bucket[0] + self.window_seconds - now))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many requests. Please try again in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )

        bucket.append(now)

    def reset(self) -> None:
        """Clears all tracked windows (useful in isolated tests)."""
        self._hits.clear()


auth_rate_limiter = RateLimiter(max_requests=10, window_seconds=300, scope="auth")
ai_rate_limiter = RateLimiter(max_requests=15, window_seconds=60, scope="ai")
