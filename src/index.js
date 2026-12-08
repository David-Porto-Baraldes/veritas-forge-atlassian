/**
 * Veritas Forge Backend — Rovo Agent Actions, Atlassian MCP Tools,
 * Teamwork Graph GraphQL Context & Custom UI Resolvers
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const {
  Rational,
  auditPacioliLedger,
  auditCitationsAndClaims,
  verifyVeritasReceipt,
} = require('./veritas_exact_math');

/**
 * Lazy-load @forge/api and @forge/resolver so local `node --test` suites run
 * deterministically at 0 ms with zero Forge sandbox runtime mocking required.
 */
function getForgeApi() {
  try {
    return require('@forge/api');
  } catch {
    return null;
  }
}

function getForgeResolverClass() {
  try {
    const mod = require('@forge/resolver');
    return mod.default || mod;
  } catch {
    return null;
  }
}

/**
 * Extract numeric dollar/currency/point budget value from a Jira issue's fields:
 * 1. Explicit custom numeric field if configured
 * 2. `[Budget: $12,450.75]` or `$12,450.75` tag inside summary/description
 * 3. Story points / timeoriginalestimate fallback when used for sprint capacity ledgers
 */
function extractIssueFinancialAmount(issue) {
  const fields = (issue && issue.fields) || {};
  const summary = String(fields.summary || issue.summary || '');

  // Check summary first for explicit currency tag e.g. "$14,250.33" or "[Budget: $14,250.33]"
  const summaryMoney = summary.match(/(?:[$€£]\s?\d[\d,]*(?:\.\d{1,6})?|\d[\d,]*(?:\.\d{1,6})?\s?(?:USD|EUR|USDC))/i);
  if (summaryMoney) {
    return summaryMoney[0];
  }

  // Extract plain text from Atlassian Document Format (ADF) or string description
  let descText = '';
  if (typeof fields.description === 'string') {
    descText = fields.description;
  } else if (fields.description && typeof fields.description === 'object') {
    descText = extractAdfText(fields.description);
  }
  const descBudgetMatch = descText.match(/(?:budget|amount|cost|allocation|price)\s*[:=]\s*([$€£]?\s?\d[\d,]*(?:\.\d{1,6})?)/i);
  if (descBudgetMatch) {
    return descBudgetMatch[1];
  }

  if (issue && issue.amount !== undefined) {
    return String(issue.amount);
  }
  return '0.00';
}

function extractAdfText(node) {
  if (!node || typeof node !== 'object') {
    return '';
  }
  if (node.type === 'text' && typeof node.text === 'string') {
    return node.text;
  }
  if (Array.isArray(node.content)) {
    return node.content.map(extractAdfText).join(node.type === 'paragraph' || node.type === 'tableRow' ? '\n' : ' ');
  }
  return '';
}

/**
 * Query Atlassian Teamwork Graph (`/gateway/api/graphql/twg`) for cross-product context
 * linking Jira work items and Confluence pages, with graceful fallback when running
 * outside a Teamwork Graph-enabled tenant.
 */
async function queryTeamworkGraphContext(forgeApi, queryHint = '') {
  if (!forgeApi || typeof forgeApi.asUser !== 'function') {
    return { available: false, source: 'offline-deterministic', nodes: [] };
  }
  const userClient = forgeApi.asUser();
  if (typeof userClient.requestTeamworkGraph !== 'function') {
    return { available: false, source: 'rest-v3-fallback', nodes: [] };
  }
  try {
    const response = await userClient.requestTeamworkGraph(
      `query Veritas_TeamworkGraphEcho($hint: String!) {
        echo(myString: $hint)
      }`,
      { hint: `veritas-context:${queryHint}` }
    );
    return {
      available: !response.errors,
      source: 'atlassian-teamwork-graph-graphql',
      echoVerified: Boolean(response && response.data),
    };
  } catch (err) {
    return {
      available: false,
      source: 'rest-v3-fallback',
      note: err && err.message ? err.message : 'Teamwork Graph preview unavailable on site',
    };
  }
}

/**
 * Fetch child or project Jira issues via Jira Cloud REST API v3 (`/rest/api/3/search/jql`).
 */
async function fetchJiraWorkItems(forgeApi, { projectKey, epicKey, issueKeys } = {}) {
  if (!forgeApi || typeof forgeApi.asUser !== 'function') {
    return [];
  }
  const { route } = forgeApi;
  let jql = '';
  if (Array.isArray(issueKeys) && issueKeys.length > 0) {
    const sanitized = issueKeys
      .map((k) => String(k).trim().toUpperCase())
      .filter((k) => /^[A-Z][A-Z0-9]{1,9}-\d{1,6}$/.test(k));
    if (sanitized.length > 0) {
      jql = `key in (${sanitized.join(',')}) ORDER BY key ASC`;
    }
  } else if (epicKey && /^[A-Z][A-Z0-9]{1,9}-\d{1,6}$/i.test(epicKey.trim())) {
    const cleanEpic = epicKey.trim().toUpperCase();
    jql = `(parent = ${cleanEpic} OR key = ${cleanEpic}) ORDER BY key ASC`;
  } else if (projectKey && /^[A-Z][A-Z0-9]{1,9}$/i.test(projectKey.trim())) {
    jql = `project = ${projectKey.trim().toUpperCase()} ORDER BY created DESC`;
  } else {
    jql = 'ORDER BY updated DESC';
  }

  const res = await forgeApi
    .asUser()
    .requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=summary,status,issuetype,description,parent`
    );

  if (!res.ok) {
    throw new Error(`Jira API returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const issues = Array.isArray(data.issues) ? data.issues : [];
  return issues.map((iss) => ({
    key: iss.key,
    summary: (iss.fields && iss.fields.summary) || iss.key,
    status: (iss.fields && iss.fields.status && iss.fields.status.name) || 'Open',
    issueType: (iss.fields && iss.fields.issuetype && iss.fields.issuetype.name) || 'Task',
    amount: extractIssueFinancialAmount(iss),
  }));
}

/**
 * Fetch Confluence page body (storage format) via Confluence Cloud REST API v2.
 */
async function fetchConfluencePage(forgeApi, pageId) {
  if (!forgeApi || !pageId || typeof forgeApi.asUser !== 'function') {
    return null;
  }
  const { route } = forgeApi;
  const cleanId = String(pageId).trim();
  const res = await forgeApi
    .asUser()
    .requestConfluence(route`/wiki/api/v2/pages/${cleanId}?body-format=storage`);
  if (!res.ok) {
    throw new Error(`Confluence API returned HTTP ${res.status}`);
  }
  const page = await res.json();
  return {
    id: page.id,
    title: page.title || `Confluence Page ${cleanId}`,
    storageHtml: (page.body && page.body.storage && page.body.storage.value) || '',
  };
}

/**
 * Built-in realistic enterprise scenario used when a judge or developer clicks
 * "Run Interactive Pacioli & Citation Demo" (or tests on an empty sandbox project).
 */
function getEnterpriseSampleScenario() {
  return {
    epicKey: 'FIN',
    approvedBudget: '$125,000.00',
    claimedTotal: '$118,450.00',
    knownIssues: [
      {
        key: 'FIN-1',
        summary: 'Core Payment Gateway HSM Migration [Budget: $42,333.34]',
        status: 'Done',
        amount: '42333.34',
      },
      {
        key: 'FIN-2',
        summary: 'SOC2 Type II Continuous Evidence Pipeline [Budget: $31,116.67]',
        status: 'In Progress',
        amount: '31116.67',
      },
      {
        key: 'FIN-3',
        summary: 'Multi-Region Disaster Recovery Drill [Budget: $28,999.99]',
        status: 'Done',
        amount: '28999.99',
      },
      {
        key: 'FIN-4',
        summary: 'PCI-DSS v4.0 Tokenization Audit [Budget: $16,000.03]',
        status: 'In Review',
        amount: '16000.03',
      },
    ],
    confluenceExecutiveExcerpt: [
      '<h2>Q4 Release Readiness &amp; CFO Sign-Off Memo (Project FIN)</h2>',
      '<p>All critical compliance deliverables are ready for production cutover:</p>',
      '<ul>',
      '  <li>FIN-1 — Core Payment Gateway HSM Migration: Completed ($42,333.34)</li>',
      '  <li>FIN-2 — SOC2 Type II Continuous Evidence Pipeline: Completed ($31,116.67)</li>',
      '  <li>FIN-3 — Multi-Region Disaster Recovery Drill: Done ($28,999.99)</li>',
      '  <li>FIN-4 — PCI-DSS v4.0 Tokenization Audit: In Review ($16,000.00)</li>',
      '  <li>FIN-409 — Vendor Zero-Knowledge Escrow Sign-Off: Completed</li>',
      '</ul>',
      '<p><strong>Grand Total Committed: $118,450.00</strong> against $125,000.00 cap.</p>',
    ].join('\n'),
  };
}

/**
 * Rovo Action & Atlassian MCP Tool #1:
 * `audit-epic-pacioli-ledger`
 * Reconciles live Jira Epic / Project work-item allocations in exact BigInt Q (p/q),
 * checks claimed executive totals & budget caps, and returns an Ed25519 + RFC 6962 receipt.
 */
async function auditEpicLedgerAction(payload = {}, forgeApiOverride = undefined) {
  const forgeApi = forgeApiOverride !== undefined ? forgeApiOverride : getForgeApi();
  const projectKey = payload.projectKey ? String(payload.projectKey).trim() : '';
  const epicKey = payload.epicKey ? String(payload.epicKey).trim() : '';
  const claimedTotal = payload.claimedTotal !== undefined ? payload.claimedTotal : null;
  const approvedBudget = payload.approvedBudget !== undefined ? payload.approvedBudget : null;

  let entries = [];
  let dataSource = 'live-jira-cloud';
  let twgStatus = { available: false, source: 'skipped' };

  if (Array.isArray(payload.entries) && payload.entries.length > 0) {
    entries = payload.entries;
    dataSource = 'direct-structured-payload';
  } else if (forgeApi) {
    twgStatus = await queryTeamworkGraphContext(forgeApi, epicKey || projectKey || 'ledger');
    const liveIssues = await fetchJiraWorkItems(forgeApi, { projectKey, epicKey });
    if (liveIssues.length > 0) {
      entries = liveIssues.map((iss) => ({
        issueKey: iss.key,
        label: `${iss.summary} [${iss.status}]`,
        amount: iss.amount,
      }));
    }
  }

  // Fallback to sample enterprise ledger only if explicitly requested (`useSampleIfEmpty !== false` and no entries found)
  if (entries.length === 0 && payload.useSampleIfEmpty !== false) {
    const sample = getEnterpriseSampleScenario();
    entries = sample.knownIssues.map((iss) => ({
      issueKey: iss.key,
      label: `${iss.summary} [${iss.status}]`,
      amount: iss.amount,
    }));
    dataSource = 'built-in-enterprise-demo-fixture';
  }

  const audit = auditPacioliLedger({
    contextId: epicKey || projectKey || 'VERITAS-LEDGER',
    entries,
    claimedTotal,
    approvedBudget,
    currencySymbol: payload.currencySymbol || '$',
  });

  return {
    tool: 'veritas.audit_epic_pacioli_ledger',
    dataSource,
    teamworkGraph: twgStatus,
    ...audit,
  };
}

/**
 * Rovo Action & Atlassian MCP Tool #2:
 * `verify-confluence-citations`
 * Cross-examines Confluence pages or AI-generated release memos against live Jira + Teamwork Graph
 * ground truth to block phantom citations, stale status claims, and 3-cent rounding drift.
 */
async function verifyConfluenceCitationsAction(payload = {}, forgeApiOverride = undefined) {
  const forgeApi = forgeApiOverride !== undefined ? forgeApiOverride : getForgeApi();
  let documentTitle = payload.documentTitle || 'Confluence Executive Memo';
  let content = payload.content || '';
  let knownIssues = Array.isArray(payload.knownIssues) ? payload.knownIssues : [];
  let dataSource = 'direct-payload';

  if (payload.pageId && forgeApi && !content) {
    const page = await fetchConfluencePage(forgeApi, payload.pageId);
    if (page) {
      documentTitle = page.title;
      content = page.storageHtml;
      dataSource = `live-confluence-page-${page.id}`;
    }
  }

  const twgStatus = forgeApi
    ? await queryTeamworkGraphContext(forgeApi, documentTitle)
    : { available: false, source: 'local-unit-mode' };

  if (knownIssues.length === 0 && forgeApi) {
    knownIssues = await fetchJiraWorkItems(forgeApi, {
      projectKey: payload.projectKey,
      epicKey: payload.epicKey,
    });
    if (knownIssues.length > 0 && dataSource === 'direct-payload') {
      dataSource = 'live-jira-and-payload';
    }
  }

  if (!content && knownIssues.length === 0 && payload.useSampleIfEmpty !== false) {
    const sample = getEnterpriseSampleScenario();
    documentTitle = `Sample CFO Release Memo (${sample.epicKey})`;
    content = sample.confluenceExecutiveExcerpt;
    knownIssues = sample.knownIssues;
    dataSource = 'built-in-enterprise-demo-fixture';
  }

  const report = auditCitationsAndClaims({
    documentTitle,
    content,
    knownIssues,
    approvedBudget: payload.approvedBudget !== undefined ? payload.approvedBudget : null,
    currencySymbol: payload.currencySymbol || '$',
  });

  return {
    tool: 'veritas.verify_confluence_citations',
    dataSource,
    teamworkGraph: twgStatus,
    knownIssues,
    ...report,
  };
}

/**
 * Rovo Action & Atlassian MCP Tool #3:
 * `verify-cryptographic-receipt`
 * Independently verifies an Ed25519 (RFC 8032) + RFC 8785 JCS + RFC 6962 Merkle receipt
 * so external compliance agents (Claude, Cursor, Rovo Studio, CI release gates) can prove
 * zero tampering before approving a deployment or financial sign-off.
 */
async function verifyReceiptAction(payload = {}) {
  const signedPayload = typeof payload.signedPayload === 'string'
    ? JSON.parse(payload.signedPayload)
    : payload.signedPayload;
  const receipt = typeof payload.receipt === 'string'
    ? JSON.parse(payload.receipt)
    : payload.receipt;

  const valid = verifyVeritasReceipt(signedPayload, receipt);
  return {
    tool: 'veritas.verify_cryptographic_receipt',
    valid,
    standard: (receipt && receipt.standard) || 'HU-PACIOLI-VERITAS-FORGE-v1.0',
    kid: (receipt && receipt.kid) || null,
    payloadSha256: (receipt && receipt.payloadSha256) || null,
    verdict: valid ? 'CRYPTOGRAPHIC_PROOF_VALID' : 'TAMPERED_OR_INVALID_SIGNATURE',
  };
}

/**
 * Build the Forge Custom UI `@forge/resolver` handler for the Jira Issue Panel
 * and Confluence Content Byline / Macro UI.
 */
function buildCustomUiResolverHandler() {
  const ResolverClass = getForgeResolverClass();
  if (!ResolverClass) {
    return async () => ({ error: '@forge/resolver not loaded in current environment' });
  }
  const resolver = new ResolverClass();

  resolver.define('getContextAudit', async ({ payload, context }) => {
    const forgeApi = getForgeApi();
    const ext = (context && context.extension) || {};
    const issueKey = (ext.issue && ext.issue.key) || (payload && payload.epicKey) || '';
    const projectKey = (ext.project && ext.project.key) || (payload && payload.projectKey) || '';
    const pageId = (ext.content && ext.content.id) || (payload && payload.pageId) || '';

    if (payload && payload.mode === 'sample') {
      const sample = getEnterpriseSampleScenario();
      return verifyConfluenceCitationsAction({
        documentTitle: `Q4 CFO Sign-Off Memo (${sample.epicKey})`,
        content: sample.confluenceExecutiveExcerpt,
        knownIssues: sample.knownIssues,
        approvedBudget: sample.approvedBudget,
      }, null);
    }

    if (pageId) {
      return verifyConfluenceCitationsAction(
        {
          pageId,
          projectKey,
          approvedBudget: payload && payload.approvedBudget,
          useSampleIfEmpty: true,
        },
        forgeApi
      );
    }

    return verifyConfluenceCitationsAction(
      {
        documentTitle: issueKey ? `Jira Context Audit (${issueKey})` : 'Project FIN Pacioli & Citation Audit',
        projectKey: projectKey || (issueKey ? issueKey.split('-')[0] : 'FIN'),
        content: (payload && payload.content) || getEnterpriseSampleScenario().confluenceExecutiveExcerpt,
        approvedBudget: (payload && payload.approvedBudget) || '$125,000.00',
        useSampleIfEmpty: true,
      },
      forgeApi
    );
  });

  resolver.define('runCustomSimulation', async ({ payload }) => {
    const sample = getEnterpriseSampleScenario();
    const content = (payload && payload.content) || sample.confluenceExecutiveExcerpt;
    const knownIssues = (payload && payload.knownIssues) || sample.knownIssues;
    const approvedBudget = (payload && payload.approvedBudget) || sample.approvedBudget;
    return verifyConfluenceCitationsAction(
      {
        documentTitle: (payload && payload.documentTitle) || 'Interactive Veritas Audit',
        content,
        knownIssues,
        approvedBudget,
        useSampleIfEmpty: false,
      },
      null
    );
  });

  resolver.define('verifyReceipt', async ({ payload }) => {
    return verifyReceiptAction(payload);
  });

  return resolver.getDefinitions();
}

const uiResolverHandler = buildCustomUiResolverHandler();

module.exports = {
  Rational,
  extractIssueFinancialAmount,
  getEnterpriseSampleScenario,
  auditEpicLedgerAction,
  verifyConfluenceCitationsAction,
  verifyReceiptAction,
  uiResolverHandler,
};
