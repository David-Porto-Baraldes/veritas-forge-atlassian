# Veritas Ledger & Citation Guard for Atlassian Forge, Rovo & MCP

> **Build with context. Ship with confidence.**  
> Zero-Float Pacioli Exact Rational ($\mathbb{Q} = \mathbb{Z} \times \mathbb{Z}_{>0}$) Financial & Sprint Rollup Auditor + Anti-Hallucination Citation Verifier for **Jira Cloud**, **Confluence Cloud**, **Atlassian Rovo Agents (`rovo:agent`)**, **Atlassian MCP (`rovo:mcp`)**, and **Atlassian Teamwork Graph**.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Forge Runtime: nodejs24.x](https://img.shields.io/badge/Atlassian_Forge-nodejs24.x_%C2%B7_Runs_on_Atlassian-0052CC)](./manifest.yml)
[![Rovo + MCP Ready](https://img.shields.io/badge/Rovo_Agent_%2B_MCP-3_Verified_Tools-10B981)](./SKILL.md)
[![Tests: 7/7 Passing](https://img.shields.io/badge/node_--test-7%2F7_PASSED-success)](./tests/veritas.test.js)

### Live Forge Production Installation Link & Demo Video
- **Public YouTube Demo Video (`0:47` HD):** [`https://youtu.be/tCf6M0L4y6Y`](https://youtu.be/tCf6M0L4y6Y)
- **Install Veritas Ledger & Citation Guard on your Atlassian Cloud site:**  
  [`Install via Atlassian Developer Console (Jira & Confluence)`](https://developer.atlassian.com/console/install/57b43ddc-24c6-450f-835a-fa4ff081a304?signature=AYABeH8muOTGQ7rBFsZDE1LFTMkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBwjshvsUxeXhsGs7JrkipjQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMFTim9TrJWgttMgKwIBEIA7%2BWXoy%2Fc%2FgvKuuI%2BU4XlZIszoqqxg7QXD6isjWn5w5s8fWxO8ASbdjTmQidDfZrcguf2qnQWkn8Hje3IAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFmjOzQgafmj%2FHY6%2FjHEnBpAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMAcr2LAzN2J%2FsNEbHAgEQgDv9%2FQ6U5xlqJJEaYtVJc2VklLnDt2VJLO3ZGM40k4rsmx1Ge0iIGA6V2jlAcfNdHuQHmxLuUmmzERAaDQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY5xn4D7sylN4GpbC%2BIfHIYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzMIFySOMMrjgLwrBQCARCAOz3yl5xoDHOcmmWgcmAJ%2BoLz0DLqgkh1QNxrlr9WpBLJoGhqfMK2lH9shAcP5tdJtyDJXG8vC3HrgN97AgAAAAAMAAAQAAAAAAAAAAAAAAAAAP%2BD1%2F%2FnX%2FVyCTgg7M8bkLL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJMre93bT%2FIC9EcHz489kKruc0Jyelq29bXIqm8Jc2ApgwpL0xYasJhzglA79hCrXL9VB%2BeYRyt8fc2T2ClHo7LQsA%3D&product=confluence&product=jira)

---

## Live Screenshots

### 1. Atlassian Rovo Agent (`Veritas Pacioli Auditor`) Live in Confluence Cloud
![Rovo Agent Live Audit in Confluence](./docs/rovo-confluence-live-1.png)
![Rovo Agent Ed25519 Receipt in Confluence](./docs/rovo-confluence-live-2.png)

### 2. Custom UI Release Gate — Drift & Hallucination Interception (`FAIL_HOLD_RELEASE`)
![Veritas Custom UI Drift Blocked](./docs/veritas-custom-ui-drift.png)

### 3. Reconciled Exact Rational $\mathbb{Q}$ Pass + Independent Ed25519 Verification (`VERIFIED_EXACT`)
![Veritas Custom UI Verified Exact](./docs/veritas-ed25519-verified.png)

---

## 1. The Problem: Floating-Point Drift & AI Citation Hallucinations in Enterprise Sign-Offs

When finance, legal, compliance, and release-engineering teams prepare **CFO Release Sign-Off Memos**, **SOC2 / PCI-DSS Evidence Summaries**, or **Quarterly Sprint Budget Rollups** across Jira and Confluence, two silent failure modes break organizational trust:

1. **Binary Floating-Point & LLM Arithmetic Drift:** IEEE-754 floats (`0.1 + 0.2 = 0.30000000000000004`) and LLM token predictors routinely mis-sum multi-ticket budgets, currency tables, and double-entry allocations by pennies or thousands of dollars.
2. **Phantom Citations & Stale Workflow Claims:** Executive pages or AI-drafted summaries frequently cite non-existent Jira issue keys (e.g., `FIN-409`) or claim an issue is *Completed* when its live Jira / Teamwork Graph status is still *In Progress* or *In Review*.

---

## 2. Our Solution: Deterministic Exact $\mathbb{Q}$ Arithmetic + Cryptographic Receipts on Atlassian Forge

**Veritas Ledger & Citation Guard** runs 100% natively inside Atlassian's serverless **Forge** runtime (`nodejs24.x`, zero external paid APIs, zero data egress) and unites five Forge capabilities in a single cohesive architecture:

| Forge Capability | Module Key in `manifest.yml` | Purpose |
| :--- | :--- | :--- |
| **Atlassian Rovo Agent** | `rovo:agent` (`veritas-pacioli-auditor`) | Conversational financial & compliance auditor inside Jira and Confluence that delegates all math and citation checks to deterministic actions. |
| **Atlassian MCP Server** | `rovo:mcp` (`veritas-mcp-server` + [`SKILL.md`](./SKILL.md)) | Exposes 3 managed MCP tools (`app.rovo` tag `veritas`) to Rovo Studio and external MCP clients (Claude Desktop, Claude Code, Cursor). |
| **Reusable Forge Actions** | `action` (3 deterministic tools) | `audit-epic-pacioli-ledger`, `verify-confluence-citations`, and `verify-cryptographic-receipt`. |
| **Teamwork Graph Context** | `requestTeamworkGraph` + `read:graph:*` scopes | Queries unified Jira work-item and Confluence page graph context alongside Jira v3 & Confluence v2 REST APIs. |
| **Jira & Confluence Custom UI** | `jira:issuePanel` & `confluence:contentBylineItem` | Interactive visual release gate right inside Jira issues and Confluence page bylines with 1-click drift detection, reconciliation, and Ed25519 signature verification. |

### Mathematical & Cryptographic Guarantees (`src/veritas_exact_math.js`)
- **Pure `BigInt` Rational Field ($\mathbb{Q}$):** Every dollar, euro, percentage, fraction (`1/3`), and accounting negative (`($1,250.75)`) is reduced by Euclid's `gcdBigInt` to canonical $p/q \in \mathbb{Q}$ with $q > 0, \gcd(|p|, q) = 1$. Zero IEEE-754 `Number` arithmetic is ever used for ledger sums or variances.
- **Pacioli Double-Entry Invariant:** Enforces $\sum \text{Debits} - \sum \text{Credits} = 0/1$ and flags even a `$0.01` (`1/100`) discrepancy.
- **RFC 6962 Domain-Separated Binary Merkle Tree:** Commits every audited Jira work item and cited Confluence claim with `0x00` leaf prefixing and `0x01` internal node prefixing (`SHA-256`).
- **RFC 8785 Canonical JSON (JCS) + Ed25519 (RFC 8032) Signature:** Produces an independently verifiable `HU-PACIOLI-VERITAS-FORGE-v1.0` receipt using Node's native `node:crypto` module.

---

## 3. Repository Structure

```text
veritas-forge-atlassian/
├── manifest.yml                  # Forge manifest: rovo:agent, rovo:mcp, 3 actions, Jira & Confluence UI, Teamwork Graph scopes
├── SKILL.md                      # Open Agent / Atlassian MCP skill specification for external AI clients
├── package.json                  # Forge dependencies & zero-cost local test/preview scripts
├── src/
│   ├── veritas_exact_math.js     # Pure BigInt Rational (Q), Pacioli ledger, Citation Guard, RFC 8785 JCS, RFC 6962 Merkle, Ed25519
│   └── index.js                  # Forge Rovo/MCP action handlers, Teamwork Graph & Jira/Confluence API bridge, Custom UI resolver
├── static/veritas-ui/
│   ├── index.html                # Custom UI for Jira Issue Panel & Confluence Content Byline
│   ├── app.js                    # Interactive inspector + live Ed25519 signature verification
│   └── icon.svg                  # Vector Q-Shield icon
├── scripts/
│   └── preview_server.js         # Zero-cost local HTTP inspector (http://127.0.0.1:8788) for judges & offline testing
└── tests/
    └── veritas.test.js           # 7/7 deterministic Node.js unit & integration tests
```

---

## 4. Quick Start: Local Verification & Atlassian Forge Deployment

### A. Run the Deterministic Test Suite (0 ms network, 100% offline)
```bash
npm test
```

### B. Launch the Interactive Local Inspector (`http://127.0.0.1:8788`)
```bash
npm run preview
```

### C. Deploy & Install to Your Atlassian Cloud Developer Site
Requires Node.js 22 LTS or 24 LTS and an Atlassian API Token (`FORGE_EMAIL` & `FORGE_API_TOKEN`):
```bash
npx forge register veritas-ledger-citation-guard
npx forge lint
npx forge deploy -e production
npx forge install --product jira --site <your-site>.atlassian.net --environment production --non-interactive
npx forge install --product confluence --site <your-site>.atlassian.net --environment production --non-interactive
```

---

## 5. License

Licensed under the **Apache License, Version 2.0** ([`LICENSE`](./LICENSE)).
