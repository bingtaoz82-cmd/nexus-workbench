#!/usr/bin/env python3
"""NEXUS · local static server with a tiny LAN helper endpoint.

Usage:
    python3 server.py                # 0.0.0.0:4173, open from any device on the same Wi-Fi
    PORT=8080 python3 server.py      # custom port

No third-party packages are required.
"""
from __future__ import annotations

import argparse
import ipaddress
import json
import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_FILES = {
    "/",
    "/index.html",
    "/styles.css",
    "/styles-v2.css",
    "/app.js",
    "/manifest.webmanifest",
    "/sw.js",
}
PUBLIC_PREFIXES = ("/assets/", "/screenshots/")


def is_local_hostname(host: str) -> bool:
    """Only reveal LAN addresses to clients that are already on localhost/LAN."""
    host = host.strip().lower().strip("[]")
    if host in {"localhost", "::1"}:
        return True
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return False
    return address.is_loopback or address.is_private


def local_ipv4_addresses() -> list[str]:
    """Return plausible LAN IPv4 addresses for this machine, excluding loopback."""
    found: list[str] = []

    def remember(ip: str) -> None:
        if not ip:
            return
        try:
            address = ipaddress.ip_address(ip)
        except ValueError:
            return
        if not isinstance(address, ipaddress.IPv4Address):
            return
        if address.is_loopback or address.is_link_local or address.is_unspecified:
            return
        # 198.18.0.0/15 is used by benchmarking tools and common TUN/VPN clients
        # for fake-IP DNS; it is not a phone-reachable LAN address.
        if address in ipaddress.ip_network("198.18.0.0/15"):
            return
        if address in ipaddress.ip_network("100.64.0.0/10"):
            return
        if ip not in found:
            found.append(ip)

    # Primary outbound interface (does not send any packets).
    for probe in ("10.255.255.255", "192.168.1.1", "8.8.8.8"):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.connect((probe, 1))
            remember(sock.getsockname()[0])
        except OSError:
            pass
        finally:
            sock.close()

    # Extra interfaces (Wi-Fi + Ethernet, VPN excluded by private-range filter below).
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip.startswith("10.") or ip.startswith("192.168.") or any(
                ip.startswith(f"172.{n}.") for n in range(16, 32)
            ):
                remember(ip)
    except OSError:
        pass

    return found


class NexusHandler(SimpleHTTPRequestHandler):
    """Static file handler plus /api/info for the mobile-access QR panel."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".json": "application/json; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; "
            "worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
        )

    def _is_public_path(self, raw_path: str) -> bool:
        """Only expose the runnable app and its assets, never logs, docs or server code."""
        path = unquote(urlparse(raw_path).path)
        if "\x00" in path or ".." in path.split("/"):
            return False
        if path in PUBLIC_FILES:
            return True
        if not path.startswith(PUBLIC_PREFIXES):
            return False
        relative = path.lstrip("/")
        if not relative or relative.endswith("/"):
            return False
        try:
            target = (BASE_DIR / relative).resolve()
            target.relative_to(BASE_DIR.resolve())
        except (OSError, ValueError):
            return False
        return target.is_file()

    def end_headers(self) -> None:
        path = urlparse(self.path).path
        self._send_security_headers()
        if path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        elif path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=3600")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/info":
            port = self.server.server_address[1]
            host_header = (self.headers.get("Host") or "").strip().lower()
            if host_header.startswith("["):
                host = host_header[1:host_header.find("]")] if "]" in host_header else host_header
            else:
                host = host_header.split(":", 1)[0]
            # Public tunnel / remote clients get no LAN address hints.
            urls = [f"http://{ip}:{port}" for ip in local_ipv4_addresses()] if is_local_hostname(host) else []
            payload = json.dumps({"urls": urls, "port": port}, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if not self._is_public_path(self.path):
            self.send_error(404, "Not Found")
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        if not self._is_public_path(self.path):
            self.send_error(404, "Not Found")
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404, "Not Found")
        return None

    def log_message(self, fmt: str, *args) -> None:
        sys.stdout.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))
        sys.stdout.flush()


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve NEXUS on your local network.")
    parser.add_argument("--host", default=os.environ.get("HOST", "0.0.0.0"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "4173")))
    args = parser.parse_args()

    ThreadingHTTPServer.allow_reuse_address = True
    try:
        server = ThreadingHTTPServer((args.host, args.port), NexusHandler)
    except OSError as exc:
        print(f"无法监听 {args.host}:{args.port}：{exc}", file=sys.stderr)
        print("请确认端口没有被占用，或用 PORT=8080 python3 server.py 换一个端口。", file=sys.stderr)
        raise SystemExit(1)

    print("\n  NEXUS · 个人工作台 已启动")
    print(f"  本机访问   http://127.0.0.1:{args.port}")
    for ip in local_ipv4_addresses():
        print(f"  手机访问   http://{ip}:{args.port}")
    if not local_ipv4_addresses():
        print("  手机访问   请确认电脑已连接 Wi-Fi / 局域网，然后查看本机局域网 IP")
    print("  提示       手机和电脑需在同一 Wi-Fi；按 Ctrl+C 停止服务")
    print("  隐私       公网只开放应用文件与 /api/info，不提供源码、文档、备份或日志\n")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
