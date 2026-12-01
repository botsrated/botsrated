#!/usr/bin/env python3
"""BotsRated Guard composite Action helper.

Talks only to the public BotsRated pin APIs:
  GET  {api-base}/v1/pin/lock?url=
  POST {api-base}/v1/pin/check   {"pins":[...]}

No production deploy token. An optional caller-supplied API or toolkit key is sent as
Authorization: Bearer and is never printed. Standard library only.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

DEFAULT_BASE = "https://botsrated.com"
USER_AGENT = "botsrated-guard-action/1 (+https://github.com/botsrated/botsrated/tree/main/integrations/github-action)"
MAX_PINS = 25


def truthy(name: str, default: str = "false") -> bool:
    return os.environ.get(name, default).strip().lower() in {"1", "true", "yes", "on"}


def api_base() -> str:
    return os.environ.get("BOTSRATED_API_BASE", DEFAULT_BASE).rstrip("/")


def fail(message: str, code: int = 1) -> None:
    print(f"::error::{message}")
    raise SystemExit(code)


def redact_headers(headers: dict[str, str]) -> dict[str, str]:
    out = {}
    for k, v in headers.items():
        if k.lower() == "authorization":
            out[k] = "Bearer [redacted]"
        else:
            out[k] = v
    return out


def request(method: str, url: str, body: dict[str, Any] | None = None) -> tuple[int, Any]:
    data = None if body is None else json.dumps(body).encode()
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    key = os.environ.get("BOTSRATED_API_KEY", "").strip()
    if key:
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode()
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode()
        try:
            payload = json.loads(raw) if raw else {"error": {"message": raw}}
        except json.JSONDecodeError:
            payload = {"error": {"message": raw[:500] or exc.reason}}
        return exc.code, payload


def api_error_message(payload: Any) -> str:
    if isinstance(payload, dict):
        err = payload.get("error")
        if isinstance(err, dict):
            code = err.get("code") or ""
            msg = err.get("message") or ""
            hint = err.get("hint") or ""
            parts = [p for p in (f"{code}: {msg}".strip(": "), hint) if p]
            return " ".join(parts)
        if "message" in payload:
            return str(payload["message"])
    return "request failed"


def extract_pins(obj: Any) -> list[dict[str, Any]]:
    if isinstance(obj, list):
        pins = obj
    elif isinstance(obj, dict):
        if isinstance(obj.get("pins"), list):
            pins = obj["pins"]
        elif isinstance(obj.get("pin"), dict):
            pins = [obj["pin"]]
        elif "url" in obj and not any(k in obj for k in ("format", "signature", "kind")):
            pins = [obj]
        else:
            fail("pins JSON must be a pins array, a {\"pins\": [...]} object, or a /v1/pin/lock document")
    else:
        fail("pins JSON must be an object or array")

    cleaned: list[dict[str, Any]] = []
    for item in pins:
        if not isinstance(item, dict):
            fail("each pin must be an object")
        # Unwrap a nested lock document if someone pasted one into the array.
        if isinstance(item.get("pin"), dict) and "url" in item["pin"]:
            item = item["pin"]
        pin = {}
        for key in ("url", "host", "type", "tools_sha256", "tool_count", "auth_sha256", "price_usd", "payto"):
            if key in item and item[key] is not None:
                pin[key] = item[key]
        if "url" not in pin and "host" not in pin:
            fail("each pin needs a url or host")
        cleaned.append(pin)
    if not cleaned:
        fail("no pins found")
    if len(cleaned) > MAX_PINS:
        fail(f"at most {MAX_PINS} pins per call; got {len(cleaned)}")
    return cleaned


def load_pins() -> list[dict[str, Any]]:
    inline = os.environ.get("BOTSRATED_PINS", "").strip()
    if inline:
        try:
            return extract_pins(json.loads(inline))
        except json.JSONDecodeError as exc:
            fail(f"inputs.pins is not valid JSON: {exc}")
    path = os.environ.get("BOTSRATED_PINS_FILE", ".botsrated-pins.json").strip() or ".botsrated-pins.json"
    if not os.path.isfile(path):
        fail(
            f"pins file not found: {path}. Create one with mode: lock and a url "
            "(GET /v1/pin/lock), or pass inputs.pins."
        )
    try:
        return extract_pins(json.loads(open(path, encoding="utf-8").read()))
    except json.JSONDecodeError as exc:
        fail(f"{path} is not valid JSON: {exc}")
    return []


def write_output(name: str, value: str) -> None:
    out = os.environ.get("GITHUB_OUTPUT")
    if not out:
        return
    # Multiline values need a delimiter.
    if "\n" in value:
        delim = "ghadelim"
        while delim in value:
            delim += "x"
        block = f"{name}<<{delim}\n{value}\n{delim}\n"
    else:
        block = f"{name}={value}\n"
    with open(out, "a", encoding="utf-8") as fh:
        fh.write(block)


def write_summary(markdown: str) -> None:
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    with open(path, "a", encoding="utf-8") as fh:
        fh.write(markdown)
        if not markdown.endswith("\n"):
            fh.write("\n")


def mode_lock() -> int:
    url = os.environ.get("BOTSRATED_URL", "").strip()
    if not url:
        fail("mode=lock requires inputs.url")
    endpoint = api_base() + "/v1/pin/lock?" + urllib.parse.urlencode({"url": url})
    status, payload = request("GET", endpoint)
    if status != 200:
        fail(f"/v1/pin/lock returned {status}: {api_error_message(payload)}")
    text = json.dumps(payload, indent=2)
    path = os.environ.get("BOTSRATED_PINS_FILE", ".botsrated-pins.json").strip() or ".botsrated-pins.json"
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
        fh.write("\n")
    pin = payload.get("pin") if isinstance(payload, dict) else None
    print(f"Wrote pin lock document to {path}")
    if isinstance(pin, dict):
        # Do not print payto if the caller later added one; the official lock API does not return it.
        safe = {k: pin[k] for k in pin if k.lower() != "payto"}
        print("pin:", json.dumps(safe, sort_keys=True))
    write_output("summary", json.dumps({"mode": "lock", "path": path}))
    write_output("results", json.dumps([pin] if isinstance(pin, dict) else []))
    write_summary(
        "## BotsRated Guard\n\n"
        f"Built a pin for `{url}` with `GET /v1/pin/lock` and wrote `{path}`. "
        "Commit that file and run this Action with `mode: check` on later jobs.\n"
    )
    return 0


def mode_check() -> int:
    pins = load_pins()
    endpoint = api_base() + "/v1/pin/check"
    status, payload = request("POST", endpoint, {"pins": pins})
    if status == 429:
        fail(f"/v1/pin/check returned 429: {api_error_message(payload)} Free calls use the daily free-check quota.")
    if status != 200:
        fail(f"/v1/pin/check returned {status}: {api_error_message(payload)}")

    summary = payload.get("summary") if isinstance(payload, dict) else None
    results = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(summary, dict) or not isinstance(results, list):
        fail("unexpected /v1/pin/check response: missing summary or results")

    write_output("summary", json.dumps(summary, sort_keys=True))
    write_output("results", json.dumps(results))

    lines = [
        "## BotsRated Guard",
        "",
        f"Compared {summary.get('pins', len(results))} pin(s) with BotsRated's latest measurement "
        "(`POST /v1/pin/check`). A change is a fact, not a finding about the seller.",
        "",
        "| Host | Status | Changed fields |",
        "| --- | --- | --- |",
    ]
    for row in results:
        if not isinstance(row, dict):
            continue
        host = row.get("host") or row.get("input") or ""
        status_text = row.get("status") or ""
        changed = row.get("changed") or []
        if isinstance(changed, list):
            changed_s = ", ".join(str(x) for x in changed) or "—"
        else:
            changed_s = str(changed)
        lines.append(f"| {host} | {status_text} | {changed_s} |")
    lines.extend(
        [
            "",
            f"match: {summary.get('match', 0)} · changed: {summary.get('changed', 0)} · "
            f"unreachable_at_last_check: {summary.get('unreachable_at_last_check', 0)} · "
            f"not_covered: {summary.get('not_covered', 0)}",
            "",
        ]
    )
    note = payload.get("note") if isinstance(payload, dict) else None
    if note:
        lines.append(str(note))
        lines.append("")
    write_summary("\n".join(lines) + "\n")
    print("\n".join(lines))

    fail_statuses = set()
    if truthy("BOTSRATED_FAIL_ON_CHANGED", "true"):
        fail_statuses.add("changed")
    if truthy("BOTSRATED_FAIL_ON_UNREACHABLE", "false"):
        fail_statuses.add("unreachable_at_last_check")
    if truthy("BOTSRATED_FAIL_ON_NOT_COVERED", "false"):
        fail_statuses.add("not_covered")

    hits = [row for row in results if isinstance(row, dict) and row.get("status") in fail_statuses]
    if hits:
        names = ", ".join(str(row.get("host") or row.get("input") or "pin") + f" ({row.get('status')})" for row in hits)
        fail(f"{len(hits)} pin(s) failed the job: {names}")
    return 0


def main() -> int:
    mode = os.environ.get("BOTSRATED_MODE", "check").strip().lower() or "check"
    if mode == "lock":
        return mode_lock()
    if mode == "check":
        return mode_check()
    fail(f"unknown mode {mode!r}; use check or lock")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
