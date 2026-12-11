---
name: veritas-pacioli-mcp
description: Deterministic Pacioli Exact Rational (Q = p/q) Budget Auditor & Confluence Citation Anti-Hallucination Verifier exposed via Atlassian Forge MCP (`rovo:mcp`) and Rovo Agent (`rovo:agent`).
license: Apache-2.0
metadata:
  platform: atlassian-forge
  standard: HU-PACIOLI-VERITAS-FORGE-v1.0
  rovo_tag: veritas
---

# Veritas Ledger & Citation Guard — Atlassian MCP Skill (`rovo:mcp`)

Use this skill whenever an AI coding agent, CFO workflow assistant, release manager, or Rovo Studio teammate needs **mathematically exact financial reconciliation** or **zero-hallucination citation verification** across Jira Cloud, Confluence Cloud, and the Atlassian Teamwork Graph.

## Core Rule: Never Use Floating-Point Arithmetic on Budgets or Release Gates

Large Language Models and IEEE-754 binary floats (`0.1 + 0.2 !== 0.3`) silently introduce penny rounding errors, phantom Jira issue keys, and stale workflow status claims in executive summaries. Always delegate numerical reconciliation and citation checks to the four managed **Veritas Atlassian MCP** tools:

### 1. `audit-epic-pacioli-ledger`
- **When to call:** Whenever verifying a Jira Epic rollup, sprint financial ledger, double-entry balance (`Debits == Credits`), or comparing a claimed report total against actual Jira child tasks.
- **Inputs:**
  - `projectKey` *(optional)*: Jira project key (e.g. `FIN`).
  - `epicKey` *(optional)*: Parent Epic key (e.g. `FIN-2026`).
  - `claimedTotal` *(optional)*: Currency total claimed in an executive summary (e.g. `"$118,450.00"`).
  - `approvedBudget` *(optional)*: Approved budget cap (e.g. `"$125,000.00"`).
- **Guarantee:** Computes every sum and utilization percentage in exact `BigInt` rationals ($\mathbb{Q} = \mathbb{Z} \times \mathbb{Z}_{>0}$) and signs an **RFC 8785 JCS + RFC 6962 Merkle + Ed25519** cryptographic receipt.

### 2. `verify-confluence-citations`
- **When to call:** Before publishing, approving, or signing off on any Confluence release readiness page, CFO memo, compliance audit report, or AI-generated sprint summary.
- **Inputs:**
  - `pageId` *(optional)*: Confluence Cloud Page ID to inspect directly.
  - `projectKey` *(optional)*: Jira Project Key providing ground-truth work items.
  - `content` *(optional)*: Inline Markdown or HTML draft to verify before publishing.
  - `approvedBudget` *(optional)*: Optional cap to check against verified cited issues.
- **Detects & Blocks:**
  1. `PHANTOM_JIRA_CITATION` — Hallucinated Jira keys that do not exist in Jira / Teamwork Graph.
  2. `STALE_STATUS_CLAIM` — Prose claiming an issue is *Completed/Done* when Jira status is still *In Progress* or *Blocked*.
  3. `LINE_AMOUNT_MISMATCH` & `CLAIMED_TOTAL_MISMATCH` — Even a `$0.03` discrepancy between prose claims and live Jira allocations.

### 3. `verify-cryptographic-receipt`
- **When to call:** Whenever an external compliance pipeline or autonomous reviewer needs to verify that a `HU-PACIOLI-VERITAS-FORGE-v1.0` receipt has not been altered since audit execution.
- **Inputs:**
  - `signedPayload`: Canonical JSON string of the signed audit fields.
  - `receipt`: JSON string of the Ed25519 receipt (`publicKeyHex`, `payloadSha256`, `signatureHex`).

### 4. `audit-milestone-escrow-dag` (`HU-VERITAS-MILESTONE-ESCROW-DAG/1.0`)
- **When to call:** Whenever reconciling a **multi-currency Jira Epic** (`USD`, `EUR`, `GBP`, `JPY`, `USDC`), verifying **Atlassian Teamwork Graph dependency DAGs** (cycle detection + transitive upstream blocker propagation), scanning release notes for leaked API tokens (`ATATT...`) or PII, and enforcing a **Cost-Zero-Stop milestone tranche escrow gate** (`1/2`, `1/4`, `1/4`).
- **Inputs:**
  - `projectKey` / `epicKey` *(optional)*: Live Jira project or parent Epic key.
  - `baseCurrency` *(optional)*: Settlement currency code (default `"USD"`).
  - `approvedBudget` / `claimedTotal` *(optional)*: Cap and executive claimed total in base currency.
  - `mode` *(optional)*: `"clean"` or `"blocked"` built-in 4-currency Teamwork Graph demo fixture.
- **Guarantee:** Zero float literals (`BigInt` `RationalQ` banker's rounding), lexicographical Kahn topological order + iterative Tarjan SCC cycle extraction, 7-leaf `RFC 6962` (`0x00`/`0x01`) Merkle certificate with $O(\log N)$ inclusion proofs, `crypto.timingSafeEqual`, and `Ed25519` signature verification.
