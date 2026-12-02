"""One shared rate limiter (booking now, login later). In-memory, per process."""

import ipaddress

from fastapi import Request
from slowapi import Limiter


def client_ip(request: Request, *, ipv6_prefix: int = 64) -> str:
    """The client's address as a rate-limit key.

    Fly-Client-IP is only trusted when the app runs behind Fly's proxy (setting
    BEHIND_FLY_PROXY), because elsewhere any client could send its own value.
    IPv6 clients usually own a whole /64, so they are grouped by that network;
    otherwise every request could come from a fresh address with a fresh limit.
    """
    raw = None
    if request.app.state.settings.behind_fly_proxy:
        raw = request.headers.get("fly-client-ip")
    if not raw and request.client:
        raw = request.client.host
    try:
        ip = ipaddress.ip_address((raw or "").strip())
    except ValueError:
        return "unknown"
    if ip.version == 6:
        return str(ipaddress.ip_network(f"{ip}/{ipv6_prefix}", strict=False))
    return str(ip)


def login_network(request: Request) -> str:
    """The key for the failed-login counters: like client_ip, but IPv6 by /48.

    A cheap server can come with a routed /48 (65,536 /64s), which would otherwise give
    one machine enough keys to reach the per-username backstop on its own.
    """
    return client_ip(request, ipv6_prefix=48)


limiter = Limiter(key_func=client_ip)
