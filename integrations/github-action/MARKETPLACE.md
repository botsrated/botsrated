# GitHub Marketplace listing copy

The Action's dedicated public repo is https://github.com/botsrated/guard-action,
with `action.yml` at the root and release `v1.0.0`.

The listing is **not live** until an org owner opens the release edit page,
accepts the GitHub Marketplace Developer Agreement if asked, checks **Publish
this Action to the GitHub Marketplace**, chooses categories, and updates the
release (2FA required):

https://github.com/botsrated/guard-action/releases/edit/v1.0.0

Official steps: https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace

## Listing copy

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
