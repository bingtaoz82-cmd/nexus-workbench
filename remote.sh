#!/usr/bin/env bash
# NEXUS remote access helper — starts the local app plus a temporary public
# HTTPS URL through Cloudflare Quick Tunnel (no Cloudflare account required).
#
#   ./remote.sh start      start app + tunnel and print the public URL
#   ./remote.sh status     show local server / public tunnel status
#   ./remote.sh url        print the current public URL
#   ./remote.sh stop       stop only the public tunnel
#   ./remote.sh stop-all   stop the tunnel and the local server
set -euo pipefail
cd "$(dirname "$0")"

RUNTIME=".runtime"
BIN="$RUNTIME/bin/cloudflared"
LOG="$RUNTIME/cloudflared.log"
PID_FILE="$RUNTIME/cloudflared.pid"
URL_FILE="$RUNTIME/public-url.txt"
SERVER_PID_FILE="$RUNTIME/server.pid"
SERVER_LOG="$RUNTIME/server.log"
PORT="${PORT:-4173}"
mkdir -p "$RUNTIME" "$RUNTIME/bin"

find_url() {
  grep -Eo 'https://[a-zA-Z0-9.-]+\.trycloudflare\.com' "$LOG" 2>/dev/null | head -1 || true
}

tunnel_running() {
  [ -f "$PID_FILE" ] || return 1
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null
}

server_running() {
  [ -f "$SERVER_PID_FILE" ] || return 1
  local pid
  pid="$(cat "$SERVER_PID_FILE" 2>/dev/null || true)"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null
}

server_ok() {
  curl -fsS --max-time 2 "http://127.0.0.1:${PORT}/" >/dev/null 2>&1
}

online_url() {
  if [ -s "$URL_FILE" ]; then
    cat "$URL_FILE"
  elif [ -f "$LOG" ]; then
    find_url
  fi
}

ensure_cloudflared() {
  if [ -x "$BIN" ]; then return; fi
  local asset
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) asset="cloudflared-darwin-arm64.tgz" ;;
    Darwin-x86_64) asset="cloudflared-darwin-amd64.tgz" ;;
    Linux-x86_64) asset="cloudflared-linux-amd64" ;;
    Linux-aarch64|Linux-arm64) asset="cloudflared-linux-arm64" ;;
    *) echo "暂不支持当前平台：$(uname -s) $(uname -m)" >&2; exit 1 ;;
  esac
  echo "首次使用，正在下载 Cloudflare 官方 cloudflared 客户端…" >&2
  curl -fL --silent --show-error --max-time 180 \
    "https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}" \
    -o "$RUNTIME/cloudflared.download"
  case "$asset" in
    *.tgz) tar -xzf "$RUNTIME/cloudflared.download" -C "$RUNTIME/bin" ;;
    *) mv "$RUNTIME/cloudflared.download" "$BIN" ;;
  esac
  rm -f "$RUNTIME/cloudflared.download"
  chmod 755 "$BIN"
}

ensure_server() {
  if server_ok; then return; fi
  if server_running; then
    sleep 1
    if server_ok; then return; fi
  fi
  echo "启动本地 NEXUS 服务（端口 ${PORT}）…" >&2
  nohup python3 -u server.py >"$SERVER_LOG" 2>&1 &
  echo $! >"$SERVER_PID_FILE"
  sleep 1
  if ! server_ok; then
    echo "本地服务启动失败，请查看 ${SERVER_LOG}" >&2
    exit 1
  fi
}

start() {
  ensure_cloudflared
  ensure_server
  if tunnel_running; then
    local existing
    existing="$(online_url)"
    if [ -n "$existing" ]; then
      printf '%s\n' "$existing" >"$URL_FILE"
      echo "公网隧道已经在运行：$existing"
      return
    fi
    echo "检测到旧的隧道进程但没有地址，正在重启…"
    stop_tunnel
  fi
  : >"$LOG"
  nohup "$BIN" tunnel --url "http://127.0.0.1:${PORT}" --no-autoupdate >"$LOG" 2>&1 &
  echo $! >"$PID_FILE"
  local url=""
  local i
  for i in $(seq 1 35); do
    url="$(find_url)"
    [ -n "$url" ] && break
    tunnel_running || break
    sleep 1
  done
  if [ -z "$url" ]; then
    echo "公网隧道启动失败，最近日志：" >&2
    tail -20 "$LOG" >&2 || true
    exit 1
  fi
  printf '%s\n' "$url" >"$URL_FILE"
  echo
  echo "  NEXUS 公网地址（HTTPS）"
  echo "  $url"
  echo
  echo "  这是 Cloudflare 临时公网隧道：无账号，也无可用性保证。"
  echo "  电脑保持开机联网，公网地址才可用；重启后执行 ./remote.sh start 获取新地址。"
  echo "  同一 Wi-Fi 的局域网地址仍然可用：http://127.0.0.1:${PORT}/"
  echo
}

stop_tunnel() {
  if tunnel_running; then
    kill "$(cat "$PID_FILE")" 2>/dev/null || true
    sleep 0.5
  fi
  rm -f "$PID_FILE" "$URL_FILE"
}

stop_server() {
  if server_running; then
    kill "$(cat "$SERVER_PID_FILE")" 2>/dev/null || true
    sleep 0.4
  fi
  rm -f "$SERVER_PID_FILE"
}

status() {
  if server_ok; then
    echo "本地服务：运行中  http://127.0.0.1:${PORT}/"
  else
    echo "本地服务：未运行"
  fi
  if tunnel_running; then
    local url
    url="$(online_url)"
    echo "公网隧道：运行中  ${url:-（地址尚未生成）}"
  else
    echo "公网隧道：未运行"
  fi
}

case "${1:-start}" in
  start) start ;;
  stop) stop_tunnel; echo "公网隧道已停止（本地服务保持运行）。" ;;
  stop-all) stop_tunnel; stop_server; echo "公网隧道和本地服务已停止。" ;;
  restart) stop_tunnel; start ;;
  url)
    if tunnel_running; then
      online_url
    else
      echo "公网隧道未运行。执行 ./remote.sh start 启动。" >&2
      exit 1
    fi
    ;;
  status) status ;;
  *) echo "用法：./remote.sh {start|status|url|stop|stop-all|restart}" >&2; exit 2 ;;
esac
