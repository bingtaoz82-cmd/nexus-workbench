#!/usr/bin/env bash
# Start NEXUS on the local network. Optional: ./start.sh --port 8080
set -euo pipefail
cd "$(dirname "$0")"
exec python3 server.py "$@"
