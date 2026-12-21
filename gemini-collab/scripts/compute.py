#!/usr/bin/python3
"""Read or choose the project's compute preference. Never provisions a runtime."""
import argparse
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import time
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import duo
from side import sources

CLI = Path.home() / ".local/bin/colab"
DB = duo.ROOT / "compute.sqlite3"
OPTIONS = ("colab", "local", "ask")


def inspect_usage(output):
    line = re.sub(r"\x1b\[[0-9;]*m", "", output).replace(",", "")

    def value(rx, typ=float):
        found = re.search(rx, line, re.I)
        if not found:
            raise ValueError("无法识别 Colab 的返回格式，请在终端检查 colab usage。")
        return typ(found[1])

    return dict(
        balance=value(r"Current balance:\s*([0-9.]+)"),
        rate=value(r"Usage rate:\s*([0-9.]+)"),
        active=value(r"Active assignments:\s*([0-9]+)", int),
        checked=int(time.time()),
    )


def usage():
    if not CLI.is_file():
        raise ValueError("未找到 Google Colab CLI。")
    env = sources.clean_env()
    env.update(NO_COLOR="1", BROWSER="/usr/bin/false")
    try:
        check = subprocess.run(
            [str(CLI), "usage"],
            env=env,
            cwd=duo.ROOT,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=18,
        )
    except (OSError, subprocess.TimeoutExpired):
        raise ValueError(
            "Colab 暂未连接，请检查网络或在终端用 colab sessions 确认登录。"
        )
    if check.returncode:
        raise ValueError(
            "Colab 暂时不可用，请检查网络或在终端用 colab sessions 确认登录。"
        )
    return inspect_usage(check.stdout + "\n" + check.stderr)


def read(root, preference=None, refresh=False):
    root = str(Path(root).resolve())
    if preference is not None and preference not in OPTIONS:
        raise ValueError("请选择 Colab 优先、本地优先或每次询问。")
    new_usage = usage() if refresh else None
    con = sqlite3.connect(DB, timeout=6)
    try:
        with con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
            )

            def put(k, v):
                con.execute(
                    "INSERT OR REPLACE INTO preferences(key,value) VALUES (?,?)",
                    (k, json.dumps(v)),
                )

            def get(k, fallback):
                row = con.execute(
                    "SELECT value FROM preferences WHERE key=?", (k,)
                ).fetchone()
                return json.loads(row[0]) if row else fallback

            if preference is not None:
                put(root, preference)
            if new_usage is not None:
                put("usage", new_usage)
            return dict(
                preference=get(root, "colab"),
                available=CLI.is_file(),
                usage=get("usage", None),
            )
    finally:
        con.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="项目算力选择与 Colab 状态，不启动实例。"
    )
    parser.add_argument("--set", dest="mode", choices=OPTIONS)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    try:
        print(
            json.dumps(read(os.getcwd(), args.mode, args.refresh), ensure_ascii=False)
        )
    except ValueError as ex:
        sys.exit(str(ex))
