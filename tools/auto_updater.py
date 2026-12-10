#!/usr/bin/env python3
"""
VIE-Translate — Translate Toad AI
tools/auto_updater.py — Zero-dependency background GitHub Auto-Sync Bridge (127.0.0.1:18765)

- Watches github.com/chu0n6-iot/VIE-Translate-by-me- (branch main) every 45s using ETag (0 rate-limit cost on 304)
- Automatically pulls new commits via `git` (if .git exists) or GitHub ZIP archive (no Git needed)
- Exposes localhost-only HTTP bridge on http://127.0.0.1:18765 (/health, /pull-update) restricted to chrome-extension:// origins
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

GITHUB_OWNER = "chu0n6-iot"
GITHUB_REPO = "VIE-Translate-by-me-"
GITHUB_BRANCH = "main"
HOST = "127.0.0.1"
PORT = 18765
POLL_INTERVAL_SEC = 45

COMMIT_API_URL = f"https://api.github.com/repos/{GITHUB_OWNER}/{GITHUB_REPO}/commits/{GITHUB_BRANCH}"
ATOM_FEED_URL = f"https://github.com/{GITHUB_OWNER}/{GITHUB_REPO}/commits/{GITHUB_BRANCH}.atom"
ZIP_ARCHIVE_URL = f"https://codeload.github.com/{GITHUB_OWNER}/{GITHUB_REPO}/zip/refs/heads/{GITHUB_BRANCH}"


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


class AutoSyncManager:
    def __init__(self, repo_dir: Path) -> None:
        self.repo_dir = repo_dir.resolve()
        self.lock = threading.Lock()
        self.etag: str = ""
        self.last_remote_sha: str = ""
        self.last_remote_msg: str = ""
        self.last_checked_at: float = 0.0
        self.last_synced_at: float = 0.0
        self.failed_conflict_sha: str = ""
        self.sha_marker = self.repo_dir / ".vie_synced_sha"

    def is_git_repo(self) -> bool:
        return (self.repo_dir / ".git").exists() and shutil.which("git") is not None

    def _abort_rebase_if_active(self) -> None:
        git_dir = self.repo_dir / ".git"
        if (git_dir / "rebase-merge").exists() or (git_dir / "rebase-apply").exists():
            subprocess.run(
                ["git", "-C", str(self.repo_dir), "rebase", "--abort"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=8,
            )

    def get_local_sha(self) -> str:
        if self.is_git_repo():
            try:
                out = subprocess.check_output(
                    ["git", "-C", str(self.repo_dir), "rev-parse", "HEAD"],
                    stderr=subprocess.DEVNULL,
                    timeout=6,
                )
                return out.decode("utf-8", errors="ignore").strip()
            except Exception:
                pass
        if self.sha_marker.exists():
            try:
                return self.sha_marker.read_text(encoding="utf-8").strip()
            except Exception:
                pass
        return ""

    def fetch_remote_head(self, force: bool = False) -> tuple[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "VIE-Translate-AutoUpdater/2.0",
        }
        if not force and self.etag:
            headers["If-None-Match"] = self.etag

        try:
            req = urllib.request.Request(COMMIT_API_URL, headers=headers)
            with urllib.request.urlopen(req, timeout=8) as resp:
                self.etag = resp.headers.get("ETag") or self.etag
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
                sha = str(data.get("sha") or "").strip()
                msg = str((data.get("commit") or {}).get("message") or "").splitlines()[0].strip()
                if sha:
                    self.last_remote_sha = sha
                    self.last_remote_msg = msg
                self.last_checked_at = time.time()
                return self.last_remote_sha, self.last_remote_msg
        except urllib.error.HTTPError as err:
            if err.code == 304:
                self.last_checked_at = time.time()
                return self.last_remote_sha, self.last_remote_msg
        except Exception:
            pass

        # Fallback: GitHub Atom feed (not subject to 60/hr REST API limit)
        try:
            req = urllib.request.Request(
                f"{ATOM_FEED_URL}?t={int(time.time())}",
                headers={"User-Agent": "VIE-Translate-AutoUpdater/2.0"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                xml = resp.read().decode("utf-8", errors="replace")
                m = re.search(r"Commit/([0-9a-f]{40})", xml, re.IGNORECASE)
                entry_m = re.search(r"<entry>([\s\S]*?)</entry>", xml, re.IGNORECASE)
                title_m = (
                    re.search(r"<title[^>]*>([\s\S]*?)</title>", entry_m.group(1), re.IGNORECASE)
                    if entry_m
                    else None
                )
                if m:
                    self.last_remote_sha = m.group(1).strip()
                    if title_m:
                        self.last_remote_msg = title_m.group(1).strip()
                    self.last_checked_at = time.time()
        except Exception:
            pass

        return self.last_remote_sha, self.last_remote_msg

    def pull_now(self) -> dict:
        with self.lock:
            old_sha = self.get_local_sha()
            remote_sha, remote_msg = self.fetch_remote_head(force=False)

            if self.is_git_repo():
                try:
                    self._abort_rebase_if_active()
                    subprocess.run(
                        ["git", "-C", str(self.repo_dir), "fetch", "origin", GITHUB_BRANCH],
                        check=True,
                        stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE,
                        timeout=20,
                    )
                    target_sha = (
                        subprocess.check_output(
                            ["git", "-C", str(self.repo_dir), "rev-parse", f"origin/{GITHUB_BRANCH}"],
                            timeout=6,
                        )
                        .decode("utf-8", errors="ignore")
                        .strip()
                    )
                    if old_sha and target_sha and old_sha == target_sha:
                        self.failed_conflict_sha = ""
                        return {
                            "ok": True,
                            "updated": False,
                            "mode": "git",
                            "oldSha": old_sha,
                            "newSha": target_sha,
                            "commitMessage": remote_msg,
                        }

                    ff = subprocess.run(
                        ["git", "-C", str(self.repo_dir), "merge", "--ff-only", f"origin/{GITHUB_BRANCH}"],
                        stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE,
                        timeout=15,
                    )
                    if ff.returncode != 0:
                        rb = subprocess.run(
                            [
                                "git",
                                "-C",
                                str(self.repo_dir),
                                "pull",
                                "--rebase",
                                "--autostash",
                                "origin",
                                GITHUB_BRANCH,
                            ],
                            stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE,
                            timeout=20,
                        )
                        if rb.returncode != 0:
                            self._abort_rebase_if_active()
                            err_txt = rb.stderr.decode("utf-8", errors="ignore").strip() or "git pull --rebase failed"
                            self.failed_conflict_sha = target_sha or remote_sha
                            return {
                                "ok": False,
                                "updated": False,
                                "mode": "git",
                                "conflict": True,
                                "oldSha": old_sha,
                                "newSha": old_sha,
                                "error": f"Git rebase aborted due to conflict: {err_txt}",
                            }

                    self.failed_conflict_sha = ""
                    new_sha = self.get_local_sha() or target_sha
                    self.last_synced_at = time.time()
                    try:
                        self.sha_marker.write_text(new_sha, encoding="utf-8")
                    except Exception:
                        pass
                    return {
                        "ok": True,
                        "updated": new_sha != old_sha,
                        "mode": "git",
                        "oldSha": old_sha,
                        "newSha": new_sha,
                        "commitMessage": remote_msg,
                    }
                except Exception as git_err:
                    self._abort_rebase_if_active()
                    return {
                        "ok": False,
                        "updated": False,
                        "mode": "git",
                        "oldSha": old_sha,
                        "newSha": old_sha,
                        "error": str(git_err),
                    }

            # ZIP download & atomic file sync (works without Git installed)
            try:
                req = urllib.request.Request(
                    f"{ZIP_ARCHIVE_URL}?t={int(time.time())}",
                    headers={"User-Agent": "VIE-Translate-AutoUpdater/2.0"},
                )
                with urllib.request.urlopen(req, timeout=30) as resp:
                    zip_bytes = resp.read()

                with tempfile.TemporaryDirectory(prefix="vie_autoupdate_") as tmp:
                    tmp_path = Path(tmp)
                    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
                        zf.extractall(tmp_path)

                    manifests = list(tmp_path.rglob("manifest.json"))
                    if not manifests:
                        return {"ok": False, "error": "manifest.json not found in archive"}
                    src_root = manifests[0].parent

                    for item in src_root.iterdir():
                        if item.name == ".git":
                            continue
                        dest = self.repo_dir / item.name
                        if item.is_dir():
                            shutil.copytree(item, dest, dirs_exist_ok=True)
                        else:
                            shutil.copy2(item, dest)

                new_sha = remote_sha or f"zip_{int(time.time())}"
                try:
                    self.sha_marker.write_text(new_sha, encoding="utf-8")
                except Exception:
                    pass
                self.last_synced_at = time.time()
                return {
                    "ok": True,
                    "updated": new_sha != old_sha,
                    "mode": "zip",
                    "oldSha": old_sha,
                    "newSha": new_sha,
                    "commitMessage": remote_msg,
                }
            except Exception as exc:
                return {"ok": False, "error": str(exc)}

    def background_loop(self) -> None:
        while True:
            try:
                remote_sha, _ = self.fetch_remote_head(force=False)
                local_sha = self.get_local_sha()
                if remote_sha and remote_sha != local_sha and remote_sha != self.failed_conflict_sha:
                    self.pull_now()
            except Exception:
                pass
            time.sleep(POLL_INTERVAL_SEC)


def make_handler(manager: AutoSyncManager):
    class BridgeHandler(BaseHTTPRequestHandler):
        def log_message(self, _fmt: str, *_args) -> None:
            return

        def _is_allowed_host(self) -> bool:
            host = (self.headers.get("Host") or "").strip().lower()
            if not host:
                return False
            port = self.server.server_port
            return host in {"127.0.0.1", f"127.0.0.1:{port}", "localhost", f"localhost:{port}"}

        def _is_allowed_origin(self) -> bool:
            origin = (self.headers.get("Origin") or "").strip()
            if not origin:
                return True
            return origin.startswith("chrome-extension://") or origin.startswith("moz-extension://")

        def _is_trusted_caller(self) -> bool:
            origin = (self.headers.get("Origin") or "").strip()
            return (
                self.headers.get("X-VIE-Updater") == "1"
                or origin.startswith("chrome-extension://")
                or origin.startswith("moz-extension://")
            )

        def _send_json(self, status: int, payload: dict) -> None:
            origin = (self.headers.get("Origin") or "").strip()
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if origin.startswith("chrome-extension://") or origin.startswith("moz-extension://"):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-VIE-Updater")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self) -> None:
            if not self._is_allowed_host():
                self._send_json(403, {"ok": False, "error": "Forbidden host"})
                return
            if not self._is_allowed_origin():
                self._send_json(403, {"ok": False, "error": "Forbidden origin"})
                return
            self._send_json(200, {"ok": True})

        def do_GET(self) -> None:
            if not self._is_allowed_host():
                self._send_json(403, {"ok": False, "error": "Forbidden host"})
                return
            if not self._is_allowed_origin():
                self._send_json(403, {"ok": False, "error": "Forbidden origin"})
                return
            if self.path.startswith("/health"):
                if not self._is_trusted_caller():
                    self._send_json(403, {"ok": False, "error": "Missing X-VIE-Updater header or extension Origin"})
                    return
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "service": "vie-translate-auto-updater",
                        "mode": "git" if manager.is_git_repo() else "zip",
                        "repoDir": str(manager.repo_dir),
                        "localSha": manager.get_local_sha(),
                        "remoteSha": manager.last_remote_sha,
                        "lastCheckedAt": int(manager.last_checked_at * 1000),
                        "lastSyncedAt": int(manager.last_synced_at * 1000),
                    },
                )
                return
            self._send_json(404, {"ok": False, "error": "Not found"})

        def do_POST(self) -> None:
            try:
                content_len = min(int(self.headers.get("Content-Length") or 0), 65536)
                if content_len > 0:
                    self.rfile.read(content_len)
            except Exception:
                pass
            if not self._is_allowed_host():
                self._send_json(403, {"ok": False, "error": "Forbidden host"})
                return
            if not self._is_allowed_origin():
                self._send_json(403, {"ok": False, "error": "Forbidden origin"})
                return
            if self.headers.get("X-VIE-Updater") != "1":
                self._send_json(403, {"ok": False, "error": "Missing X-VIE-Updater header"})
                return
            if self.path.startswith("/pull-update"):
                result = manager.pull_now()
                self._send_json(200 if result.get("ok") else 500, result)
                return
            self._send_json(404, {"ok": False, "error": "Not found"})

    return BridgeHandler


def _find_pids_listening_on_port(port: int) -> list[int]:
    pids: set[int] = set()
    my_pid = os.getpid()

    # 1. Linux /proc/net/tcp pure-stdlib lookup (works without lsof/ss)
    proc_tcp = Path("/proc/net/tcp")
    if proc_tcp.exists():
        try:
            port_hex = f"{port:04X}"
            inodes: set[str] = set()
            for line in proc_tcp.read_text(encoding="utf-8", errors="ignore").splitlines()[1:]:
                cols = line.split()
                if len(cols) >= 10 and cols[3] == "0A":  # TCP_LISTEN
                    local_addr = cols[1]
                    if local_addr.endswith(f":{port_hex}"):
                        inodes.add(cols[9])
            if inodes:
                for proc_entry in Path("/proc").iterdir():
                    if not proc_entry.name.isdigit():
                        continue
                    pid = int(proc_entry.name)
                    if pid == my_pid:
                        continue
                    fd_dir = proc_entry / "fd"
                    try:
                        for fd_link in fd_dir.iterdir():
                            try:
                                target = os.readlink(fd_link)
                                if target.startswith("socket:[") and target[8:-1] in inodes:
                                    pids.add(pid)
                            except OSError:
                                pass
                    except OSError:
                        pass
        except Exception:
            pass

    # 2. lsof fallback (macOS / Linux)
    if not pids and shutil.which("lsof"):
        try:
            out = subprocess.check_output(
                ["lsof", "-ti", f"tcp:{port}", "-sTCP:LISTEN"],
                stderr=subprocess.DEVNULL,
                timeout=4,
            )
            for tok in out.decode("utf-8", errors="ignore").split():
                if tok.isdigit() and int(tok) != my_pid:
                    pids.add(int(tok))
        except Exception:
            pass

    # 3. Windows netstat fallback
    if not pids and os.name == "nt":
        try:
            out = subprocess.check_output(["netstat", "-ano", "-p", "TCP"], stderr=subprocess.DEVNULL, timeout=5)
            for line in out.decode("utf-8", errors="ignore").splitlines():
                cols = line.split()
                if len(cols) >= 5 and cols[1].endswith(f":{port}") and cols[3].upper() == "LISTENING":
                    if cols[4].isdigit() and int(cols[4]) != my_pid:
                        pids.add(int(cols[4]))
        except Exception:
            pass

    return sorted(pids)


def terminate_existing_listener(port: int) -> None:
    pids = _find_pids_listening_on_port(port)
    for pid in pids:
        try:
            if os.name == "nt":
                subprocess.run(["taskkill", "/PID", str(pid), "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5)
            else:
                os.kill(pid, signal.SIGTERM)
        except Exception:
            pass

    deadline = time.time() + 2.5
    while time.time() < deadline:
        try:
            with socket.create_connection((HOST, port), timeout=0.15):
                time.sleep(0.1)
        except OSError:
            break


def main() -> int:
    default_repo = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="VIE-Translate Local GitHub Auto-Sync Bridge")
    parser.add_argument("--dir", default=str(default_repo), help="Path to unpacked extension folder")
    parser.add_argument("--port", type=int, default=PORT, help="Localhost port (default: 18765)")
    parser.add_argument("--once", action="store_true", help="Pull latest update once and exit")
    parser.add_argument("--replace", action="store_true", help="Replace any existing listener on the target port")
    args = parser.parse_args()

    repo_dir = Path(args.dir).resolve()
    if not (repo_dir / "manifest.json").exists():
        print(f"[!] Khong tim thay manifest.json tai: {repo_dir}", file=sys.stderr)
        return 1

    manager = AutoSyncManager(repo_dir)
    if args.once:
        res = manager.pull_now()
        print(json.dumps(res, ensure_ascii=False))
        return 0 if res.get("ok") else 1

    if args.replace:
        terminate_existing_listener(args.port)

    watcher = threading.Thread(target=manager.background_loop, daemon=True)
    watcher.start()

    try:
        server = ReusableThreadingHTTPServer((HOST, args.port), make_handler(manager))
    except OSError:
        # Another instance is already listening on 127.0.0.1:18765
        return 0

    print(f"[VIE-Translate Auto-Updater] Listening on http://{HOST}:{args.port} -> {repo_dir}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
