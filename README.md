# Veritas Ledger & Citation Guard for Atlassian Forge, Rovo & MCP

> **Build with context. Ship with confidence.**  
> Zero-Float Pacioli Exact Rational ($\mathbb{Q} = \mathbb{Z} \times \mathbb{Z}_{>0}$) Financial & Sprint Rollup Auditor + Anti-Hallucination Citation Verifier for **Jira Cloud**, **Confluence Cloud**, **Atlassian Rovo Agents (`rovo:agent`)**, **Atlassian MCP (`rovo:mcp`)**, and **Atlassian Teamwork Graph**.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Forge Runtime: nodejs24.x](https://img.shields.io/badge/Atlassian_Forge-nodejs24.x_%C2%B7_Runs_on_Atlassian-0052CC)](./manifest.yml)
[![Rovo + MCP Ready](https://img.shields.io/badge/Rovo_Agent_%2B_MCP-4_Verified_Tools-10B981)](./SKILL.md)
[![Tests: 16/16 + 8/8 Mutants](https://img.shields.io/badge/node_--test-16%2F16_PASSED_%C2%B7_8%2F8_MUTANTS_KILLED-success)](./tests/veritas.test.js)

### Live Forge Production Installation Link & Demo Video
- **Public YouTube Demo Video (`2:14` HD 1080p — v1.1.0 368-Titan Showcase):** [`https://youtu.be/BBsTnGZshUA`](https://youtu.be/BBsTnGZshUA) *(v1.0 quick 0:47 overview: [`https://youtu.be/tCf6M0L4y6Y`](https://youtu.be/tCf6M0L4y6Y))*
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

### 4. Multi-Currency (`USD/EUR/GBP/JPY`) & Teamwork Graph Dependency DAG Escrow Gate (`FAIL_HOLD_ESCROW` vs `VERIFIED_RELEASE_ESCROW`)
![Veritas 368-Titan Escrow Gate Hold](./docs/veritas-escrow-dag-hold.png)
![Veritas 368-Titan Escrow Gate Release](./docs/veritas-escrow-dag-release.png)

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
| **Atlassian Rovo Agent** | `rovo:agent` (`veritas-pacioli-auditor`) | Conversational financial, Teamwork Graph DAG & compliance auditor inside Jira and Confluence that delegates all math, graph, and citation checks to deterministic actions. |
| **Atlassian MCP Server** | `rovo:mcp` (`veritas-mcp-server` + [`SKILL.md`](./SKILL.md)) | Exposes 4 managed MCP tools (`app.rovo` tag `veritas`) to Rovo Studio and external MCP clients (Claude Desktop, Claude Code, Cursor). |
| **Reusable Forge Actions** | `action` (4 deterministic tools) | `audit-epic-pacioli-ledger`, `verify-confluence-citations`, `verify-cryptographic-receipt`, and `audit-milestone-escrow-dag` (`HU-VERITAS-MILESTONE-ESCROW-DAG/1.0`). |
| **Teamwork Graph Context & DAG** | `requestTeamworkGraph` + `read:graph:*` scopes | Queries unified Jira work-item and Confluence page graph context, verifies lexicographical Kahn topological order, iterative Tarjan SCC cycle absence, and transitive upstream blocker resolution. |
| **Jira & Confluence Custom UI** | `jira:issuePanel` & `confluence:contentBylineItem` | Interactive visual release & multi-currency milestone escrow gate right inside Jira issues and Confluence page bylines with 1-click drift detection, Cost-Zero-Stop tranche hold, and 7-leaf RFC 6962 + Ed25519 verification. |

### Mathematical, Graph & Cryptographic Guarantees (`src/veritas_exact_math.js` & `src/veritas_milestone_escrow_dag.js`)
- **Pure `BigInt` Rational Field ($\mathbb{Q}$):** Every dollar, euro, pound, yen, percentage, fraction (`1/3`, `27/25`), and accounting negative (`($1,250.75)`) is reduced by Euclid's `gcdBigInt` to canonical $p/q \in \mathbb{Q}$ with $q > 0, \gcd(|p|, q) = 1$ and exact half-to-even `BigInt` banker's rounding. Zero IEEE-754 `Number` float arithmetic is ever used.
- **Multi-Currency Pacioli Double-Entry & Cost-Zero-Stop Milestone Escrow:** Reconciles multi-currency Jira Epics (`USD`, `EUR`, `GBP`, `JPY`, `USDC`) into base currency, enforcing $\sum \text{Debits} - \sum \text{Credits} = 0/1$ and locking `100%` of milestone escrow tranches at `0/1` (`$0.00`) if even a `$0.01` drift, phantom citation, leaked secret/PII, or transitive Teamwork Graph blocker exists.
- **Teamwork Graph Acyclic Dependency Verifier:** Computes deterministic lexicographical Kahn topological order (`LexMinHeap`) and iterative Tarjan strongly connected components (`SCC`) to expose dependency cycles and unfinished upstream blockers before CFO/release sign-off.
- **7-Leaf RFC 6962 Domain-Separated Binary Merkle Tree + Constant-Time Proofs:** Commits every pillar (`spec_seal`, `multicurrency_ledger`, `teamwork_graph_dag`, `sanctuary_secret_scan`, `governance_gates`, `escrow_tranches`, `verdict_summary`) with `0x00` leaf prefixing, `0x01` internal node prefixing (`SHA-256`), $O(\log N)$ odd-tree inclusion proofs, and `crypto.timingSafeEqual`.
- **RFC 8785 Canonical JSON (JCS) + Ed25519 (RFC 8032) Signature + 8/8 Adversarial Mutants Killed:** Produces independently verifiable `HU-PACIOLI-VERITAS-FORGE-v1.0` and `HU-VERITAS-MILESTONE-ESCROW-DAG/1.0` certificates using Node's native `node:crypto` module, with a built-in self-test suite killing `8/8` adversarial mutants (`M01..M08`) in `< 50 ms`.

---

## 3. Repository Structure

```text
veritas-forge-atlassian/
├── manifest.yml                       # Forge manifest: rovo:agent, rovo:mcp (4 tools), 4 actions, Jira & Confluence UI, Teamwork Graph scopes
├── SKILL.md                           # Open Agent / Atlassian MCP skill specification for external AI clients
├── package.json                       # Forge dependencies & zero-cost local test/mutant/preview scripts
├── src/
│   ├── veritas_exact_math.js          # Pure BigInt Rational (Q), Pacioli ledger, Citation Guard, RFC 8785 JCS, RFC 6962 Merkle, Ed25519
│   ├── veritas_milestone_escrow_dag.js# 368-Titan Multi-Currency Q Rollup, Teamwork Graph Kahn/Tarjan DAG, Zero-PII/Secret Scan & 7-Leaf Escrow Gate
│   └── index.js                       # Forge Rovo/MCP action handlers (4 tools), Teamwork Graph & Jira/Confluence API bridge, Custom UI resolver
├── static/veritas-ui/
│   ├── index.html                     # Custom UI for Jira Issue Panel & Confluence Content Byline (5 interactive actions)
│   ├── app.js                         # Interactive inspector + Multi-Currency Escrow Gate + Ed25519 & 7-Leaf Merkle verification
│   └── icon.svg                       # Vector Q-Shield icon
├── scripts/
│   └── preview_server.js              # Zero-cost local HTTP inspector (http://127.0.0.1:8788) for judges & offline testing
└── tests/
    └── veritas.test.js                # 16/16 deterministic Node.js unit, manifest & UI syntax tests + 8/8 adversarial mutants killed
```

---

## 4. Quick Start: Local Verification & Atlassian Forge Deployment

### A. Run the Deterministic 16-Test Suite & 8/8 Adversarial Mutation Kill Suite (0 ms network, 100% offline)
```bash
npm test
npm run test:mutants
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
