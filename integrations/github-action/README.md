# BotsRated Guard (GitHub Action)

A composite GitHub Action that fails a CI job when a pinned MCP server or x402
endpoint changes its tool list, quoted price, or payTo versus BotsRated's latest
measurement.

It calls the public pin APIs only:

- `GET https://botsrated.com/v1/pin/lock?url=` to build a pin
- `POST https://botsrated.com/v1/pin/check` with up to 25 pins

The Action does not pay, does not hold funds, and does not use a BotsRated
production deploy token. You set the rules (which statuses fail the job). A
change is a fact, not a finding about the seller. Dispute a measurement at
https://botsrated.com/disputes.

The Action is live on the GitHub Marketplace:

https://github.com/marketplace/actions/botsrated-guard

Use it as:

`uses: botsrated/guard-action@v1`

Repo: https://github.com/botsrated/guard-action (release v1.0.2)

This path (`botsrated/botsrated/integrations/github-action@<ref>`) still works.
Listing copy is in [MARKETPLACE.md](MARKETPLACE.md).

## Use it

Create a pins file once (commit the file in your repo):

```yaml
- uses: botsrated/guard-action@v1
  with:
    mode: lock
    url: https://mcp.example.com/mcp
    pins-file: .botsrated-pins.json
```

Or from your machine:

```bash
curl -sS "https://botsrated.com/v1/pin/lock?url=https://mcp.example.com/mcp" -o .botsrated-pins.json
```

The official lock document does not include `payTo`. If you want payTo checked,
add it yourself from the seller's own 402 answer.

Then check the pin on later jobs:

```yaml
- uses: botsrated/guard-action@v1
  with:
    pins-file: .botsrated-pins.json
    # optional, from a secret in *your* repo
    api-key: ${{ secrets.BOTSRATED_KEY }}
```

Pin `@v1` for the current v1 line, or a release tag such as `@v1.0.2`, or a commit SHA.

### Inputs

| Input | Default | Meaning |
|---|---|---|
| `mode` | `check` | `check` compares pins; `lock` builds a pin for `url` and writes `pins-file` |
| `pins-file` | `.botsrated-pins.json` | Lock document, `{ "pins": [...] }`, or a pins array |
| `pins` | (empty) | Inline JSON, used instead of `pins-file` when set |
| `url` | (empty) | Required for `mode: lock` |
| `api-base` | `https://botsrated.com` | API origin |
| `api-key` | (empty) | API key with prepaid credits. Pass from a caller secret. Do not commit it. |
| `fail-on-changed` | `true` | Fail when any pin status is `changed` |
| `fail-on-unreachable` | `false` | Fail when any pin status is `unreachable_at_last_check` |
| `fail-on-not-covered` | `false` | Fail when any pin status is `not_covered` |

Statuses come from `/v1/pin/check`: `match`, `changed`, `unreachable_at_last_check`, `not_covered`.

### Outputs

- `summary` — JSON counts from the check response
- `results` — JSON array of per-pin results

## Quota

There is no free quota. The pin calls are live lookups priced as listed at
https://botsrated.com/pricing. Pass an API key that holds prepaid credits
(https://botsrated.com/credits) as `api-key`. Without one the API answers
HTTP 402 and this Action fails the job. Buying credits is not part of this Action.

The runner needs `python3` (GitHub-hosted `ubuntu-latest` includes it).
