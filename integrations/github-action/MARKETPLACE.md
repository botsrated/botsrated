# Draft GitHub Marketplace listing (not published)

This file is listing copy only. The Action is **not** on the GitHub Marketplace.
Publishing a Marketplace listing is a public listing and needs Anton's OK.

Marketplace also requires `action.yml` at the **repository root**, plus a
release of that repository. This composite Action currently lives at
`integrations/github-action/action.yml` in `botsrated/botsrated`, so it can be
used as `botsrated/botsrated/integrations/github-action@<ref>` today, but it
cannot be listed until it is copied to a small public repo (for example
`botsrated/guard-action`) with `action.yml` at the root.

No box token can create that org repository. To publish later:

1. Create public repo `https://github.com/botsrated/guard-action`.
2. Copy `action.yml`, `check.py`, `README.md`, and this listing copy. Keep the
   MIT license used by `botsrated/botsrated`.
3. Tag a release (for example `v1.0.0`) after immutable Releases are on for
   that repo.
4. On the release page, check **Publish this Action to the GitHub Marketplace**,
   fill in the form with the copy below, and publish. Official steps:
   https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace

## Suggested listing copy

**Name:** BotsRated Guard

**Short description:** Fail a CI job when a pinned MCP or x402 endpoint changes its tool list, quoted price, or payTo.

**Long description:**

BotsRated Guard is a composite GitHub Action that compares a pinned MCP server
or x402 endpoint with BotsRated's latest measurement.

It calls `GET /v1/pin/lock` to build a pin and `POST /v1/pin/check` (up to 25
pins) to compare the tool list hash, tool count, quoted price, and payTo. The
job fails when you ask it to — by default, when any pin status is `changed`.
A change is a fact, not a finding about the seller.

The Action does not pay and does not hold funds. Free calls use the daily
free-check quota. An optional API or toolkit key can be passed from a secret
in the caller repository.

**Categories (suggested):** Continuous integration, API management

**Icon / color (already in action.yml):** git-compare / blue

Do not use these words in the published listing: safe, unsafe, trusted, scam,
guaranteed, compliant, secure, insured, trust score.
