/**
 * Comprehensive Deterministic Test Suite for Veritas Ledger & Citation Guard
 * Runs natively via `node --test` with 0 external network calls and 0.00 EUR cost.
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  Rational,
  canonicalizeJcs,
  computeRfc6962MerkleRoot,
  signVeritasReceipt,
  verifyVeritasReceipt,
  auditPacioliLedger,
  auditCitationsAndClaims,
} = require('../src/veritas_exact_math');

const {
  auditEpicLedgerAction,
  verifyConfluenceCitationsAction,
  verifyReceiptAction,
} = require('../src/index');

const { createLocalPreviewServer } = require('../scripts/preview_server');

test('1. Exact BigInt Rational Q eliminates IEEE-754 0.1 + 0.2 float drift', () => {
  const a = Rational.parse('0.1');
  const b = Rational.parse('0.2');
  const c = a.add(b);
  assert.equal(c.toFractionString(), '3/10');
  assert.equal(c.toDecimalString(2), '0.30');
  assert.notEqual(0.1 + 0.2, 0.3, 'IEEE-754 binary float drifts on 0.1 + 0.2');

  // Repeating thirds: $33.33 + $33.33 + $33.34 == $100.00, and 1/3 + 1/3 + 1/3 == 1
  const third = Rational.parse('1/3');
  assert.equal(third.add(third).add(third).toFractionString(), '1');

  // Accounting parentheses & currency symbols
  const negAcct = Rational.parse('($1,250.75)');
  assert.equal(negAcct.toFractionString(), '-5003/4');
  assert.equal(negAcct.toCurrency('$'), '-$1,250.75');
});

test('2. Pacioli double-entry ledger detects 1-cent imbalance and passes balanced books', () => {
  const unbalanced = auditPacioliLedger({
    contextId: 'JOURNAL-Q4',
    entries: [
      { id: 'J-1', label: 'Cloud Infrastructure Debit', debit: '$48,210.55', credit: '0' },
      { id: 'J-2', label: 'Security Audit Debit', debit: '$19,789.46', credit: '0' },
      { id: 'J-3', label: 'Accounts Payable Credit', debit: '0', credit: '$68,000.00' },
    ],
  });
  assert.equal(unbalanced.verdict, 'FAIL_HOLD_RELEASE');
  assert.equal(unbalanced.doubleEntryBalanced, false);
  assert.equal(unbalanced.doubleEntryDeltaQ, '1/100');
  assert.ok(unbalanced.findings.some((f) => f.code === 'PACIOLI_UNBALANCED_LEDGER'));

  const balanced = auditPacioliLedger({
    contextId: 'JOURNAL-Q4-FIXED',
    entries: [
      { id: 'J-1', label: 'Cloud Infrastructure Debit', debit: '$48,210.54', credit: '0' },
      { id: 'J-2', label: 'Security Audit Debit', debit: '$19,789.46', credit: '0' },
      { id: 'J-3', label: 'Accounts Payable Credit', debit: '0', credit: '$68,000.00' },
    ],
    claimedTotal: '$68,000.00',
    approvedBudget: '$80,000.00',
  });
  assert.equal(balanced.verdict, 'VERIFIED_EXACT');
  assert.equal(balanced.doubleEntryBalanced, true);
  assert.equal(balanced.claimedDiscrepancyQ, '0');
});

test('3. Confluence Citation Guard catches phantom Jira keys, stale statuses, and 3-cent drift', async () => {
  const res = await verifyConfluenceCitationsAction({}, null);
  assert.equal(res.verdict, 'FAIL_HOLD_RELEASE');
  // FIN-409 does not exist in knownIssues
  assert.ok(res.phantomCitations.includes('FIN-409'));
  // FIN-2 is "In Progress" in Jira but claimed "Completed" in memo
  assert.ok(res.statusMismatches.some((m) => m.key === 'FIN-2'));
  // FIN-4 is $16,000.03 in Jira but cited as $16,000.00 in memo, creating -$0.03 total drift
  assert.ok(res.amountMismatches.some((m) => m.key === 'FIN-4'));
  assert.equal(res.ledgerAudit.claimedDiscrepancyQ, '-3/100');
  assert.equal(res.ledgerAudit.exactTotalFormatted, '$118,450.03');
});

test('4. Reconciled Confluence memo achieves VERIFIED_EXACT and valid Ed25519 signature', async () => {
  const knownIssues = [
    { key: 'FIN-101', summary: 'HSM Migration', status: 'Done', amount: '42333.34' },
    { key: 'FIN-102', summary: 'SOC2 Pipeline', status: 'In Progress', amount: '31116.67' },
    { key: 'FIN-103', summary: 'DR Drill', status: 'Done', amount: '28999.99' },
    { key: 'FIN-104', summary: 'PCI Audit', status: 'In Review', amount: '16000.03' },
  ];
  const cleanHtml = `
    <h2>Q4 Release Memo</h2>
    <ul>
      <li>FIN-101: Done ($42,333.34)</li>
      <li>FIN-102: In Progress ($31,116.67)</li>
      <li>FIN-103: Done ($28,999.99)</li>
      <li>FIN-104: In Review ($16,000.03)</li>
    </ul>
    <p>Grand Total: $118,450.03</p>
  `;
  const report = auditCitationsAndClaims({
    documentTitle: 'Clean Q4 Memo',
    content: cleanHtml,
    knownIssues,
    approvedBudget: '$140,000.00',
  });
  assert.equal(report.verdict, 'VERIFIED_EXACT');
  assert.equal(report.findings.length, 0);
  assert.equal(report.groundingScorePct, '100.00%');

  const signedPayload = {
    documentTitle: report.documentTitle,
    verdict: report.verdict,
    citedCount: report.citedKeys.length,
    phantomCitations: report.phantomCitations,
    statusMismatchCount: report.statusMismatches.length,
    amountMismatchCount: report.amountMismatches.length,
    exactTotalQ: report.ledgerAudit.exactTotalQ,
    claimedDiscrepancyQ: report.ledgerAudit.claimedDiscrepancyQ,
    citationMerkleRootHex: report.citationMerkleRootHex,
    ledgerMerkleRootHex: report.ledgerAudit.merkleRootHex,
  };

  const checkOk = await verifyReceiptAction({ signedPayload, receipt: report.receipt });
  assert.equal(checkOk.valid, true);
  assert.equal(checkOk.verdict, 'CRYPTOGRAPHIC_PROOF_VALID');

  // Tampering by 1 cent must invalidate Ed25519 signature immediately
  const tamperedPayload = { ...signedPayload, exactTotalQ: '11845000/100' };
  const checkTampered = await verifyReceiptAction({ signedPayload: tamperedPayload, receipt: report.receipt });
  assert.equal(checkTampered.valid, false);
  assert.equal(checkTampered.verdict, 'TAMPERED_OR_INVALID_SIGNATURE');
});

test('5. RFC 6962 Domain-Separated Merkle root & RFC 8785 JCS determinism', () => {
  const jcsA = canonicalizeJcs({ b: 2, a: 'hello', c: [true, null, new Rational(3n, 4n)] });
  const jcsB = canonicalizeJcs({ c: [true, null, new Rational(6n, 8n)], a: 'hello', b: 2 });
  assert.equal(jcsA, jcsB);
  assert.equal(jcsA, '{"a":"hello","b":2,"c":[true,null,"3/4"]}');

  const m1 = computeRfc6962MerkleRoot([{ id: 1, v: '10' }, { id: 2, v: '20' }, { id: 3, v: '30' }]);
  const m2 = computeRfc6962MerkleRoot([{ id: 1, v: '10' }, { id: 2, v: '20' }, { id: 3, v: '30' }]);
  const mTampered = computeRfc6962MerkleRoot([{ id: 1, v: '10' }, { id: 2, v: '21' }, { id: 3, v: '30' }]);
  assert.equal(m1.rootHex, m2.rootHex);
  assert.notEqual(m1.rootHex, mTampered.rootHex);
  assert.equal(m1.treeSize, 3);
});

test('6. Mocked Jira + Confluence + Teamwork Graph live API integration in Rovo/MCP actions', async () => {
  const fakeForgeApi = {
    route: (strings, ...vals) => strings.reduce((acc, s, i) => acc + s + (vals[i] !== undefined ? vals[i] : ''), ''),
    asUser: () => ({
      requestTeamworkGraph: async () => ({ data: { echo: 'ok' } }),
      requestJira: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          issues: [
            {
              key: 'OPS-1',
              fields: {
                summary: 'Zero-Downtime DB Shard Cutover [Budget: $12,500.25]',
                status: { name: 'Done' },
                issuetype: { name: 'Task' },
              },
            },
            {
              key: 'OPS-2',
              fields: {
                summary: 'KMS Hardware Key Rotation',
                description: 'Allocation: $7,499.75',
                status: { name: 'Done' },
                issuetype: { name: 'Task' },
              },
            },
          ],
        }),
      }),
      requestConfluence: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: '998877',
          title: 'OPS Sprint 42 Sign-Off',
          body: {
            storage: {
              value: '<p>OPS-1 Done ($12,500.25) and OPS-2 Done ($7,499.75). Total: $20,000.00</p>',
            },
          },
        }),
      }),
    }),
  };

  const epicRes = await auditEpicLedgerAction(
    { projectKey: 'OPS', claimedTotal: '$20,000.00', approvedBudget: '$25,000.00' },
    fakeForgeApi
  );
  assert.equal(epicRes.verdict, 'VERIFIED_EXACT');
  assert.equal(epicRes.exactTotalFormatted, '$20,000.00');
  assert.equal(epicRes.teamworkGraph.available, true);

  const pageRes = await verifyConfluenceCitationsAction(
    { pageId: '998877', projectKey: 'OPS', approvedBudget: '$25,000.00' },
    fakeForgeApi
  );
  assert.equal(pageRes.verdict, 'VERIFIED_EXACT');
  assert.equal(pageRes.groundingScorePct, '100.00%');
});

test('7. Local preview server responds with HTTP 200 health & live audit invocation, zero secrets in repo', async () => {
  const server = createLocalPreviewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const invokeRes = await fetch(`http://127.0.0.1:${port}/api/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'runCustomSimulation', payload: {} }),
    });
    assert.equal(invokeRes.status, 200);
    const audit = await invokeRes.json();
    assert.equal(audit.verdict, 'FAIL_HOLD_RELEASE');
    assert.equal(audit.ledgerAudit.exactTotalFormatted, '$118,450.03');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // Zero hardcoded token/secret guard across repository files
  const rootDir = path.join(__dirname, '..');
  const filesToScan = [
    'manifest.yml',
    'SKILL.md',
    'src/veritas_exact_math.js',
    'src/index.js',
    'static/veritas-ui/index.html',
    'static/veritas-ui/app.js',
  ];
  const forbiddenTokenPrefix = 'ATATT' + '3xFfGF0';
  for (const rel of filesToScan) {
    const text = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.equal(text.includes(forbiddenTokenPrefix), false, `Secret token prefix leaked in ${rel}`);
  }
});
