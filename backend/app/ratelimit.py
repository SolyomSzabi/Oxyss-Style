"""One shared rate limiter (booking now, login later). In-memory, per process."""

import ipaddress

from fastapi import Request
from slowapi import Limiter


def client_ip(request: Request) -> str:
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
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    return str(ip)


limiter = Limiter(key_func=client_ip)
