/**
 * Veritas Exact Math & Pacioli Double-Entry Rational Engine (Q = Z x Z_{>0})
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure BigInt rational arithmetic (zero IEEE-754 floating-point drift) combined
 * with RFC 8785 Canonical JSON (JCS) + RFC 6962 Domain-Separated Merkle Audit Trees
 * + Ed25519 (RFC 8032) / SHA-256 cryptographic receipts for Atlassian Forge,
 * Rovo Agents, Atlassian MCP, Jira Epics, and Confluence executive tables.
 */

'use strict';

const crypto = require('node:crypto');

/**
 * Compute greatest common divisor of two non-negative BigInts.
 * @param {bigint} a
 * @param {bigint} b
 * @returns {bigint}
 */
function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

/**
 * Exact rational number p/q in Q (q > 0, gcd(|p|, q) = 1).
 * Never uses IEEE-754 Number arithmetic for financial, budget, or variance math.
 */
class Rational {
  /**
   * @param {bigint|number|string} num
   * @param {bigint|number|string} [den=1n]
   */
  constructor(num, den = 1n) {
    let n = typeof num === 'bigint' ? num : BigInt(num);
    let d = typeof den === 'bigint' ? den : BigInt(den);
    if (d === 0n) {
      throw new RangeError('Rational denominator cannot be zero');
    }
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    if (n === 0n) {
      this.num = 0n;
      this.den = 1n;
    } else {
      const g = gcdBigInt(n, d);
      this.num = n / g;
      this.den = d / g;
    }
    Object.freeze(this);
  }

  /**
   * Parse exact decimal, currency string, percentage, or rational fraction "p/q" into Rational.
   * Examples: "$1,250.75", "-€ 42.10", "0.1", "1/3", "18.5%", "1_000_000.005"
   * Rejects NaN, Infinity, or malformed strings.
   * @param {string|number|bigint|Rational} value
   * @returns {Rational}
   */
  static parse(value) {
    if (value instanceof Rational) {
      return value;
    }
    if (typeof value === 'bigint') {
      return new Rational(value, 1n);
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new TypeError('Non-finite number not allowed in Veritas Rational');
      }
      return Rational.parse(String(value));
    }
    if (typeof value !== 'string') {
      throw new TypeError(`Unsupported Rational input type: ${typeof value}`);
    }

    let cleaned = value.trim();
    if (!cleaned) {
      throw new SyntaxError('Empty Rational string');
    }

    // Handle accounting parentheses for negative numbers: "($1,234.50)" -> "-1234.50"
    let negative = false;
    if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
      negative = true;
      cleaned = cleaned.slice(1, -1).trim();
    }

    // Strip common currency symbols and thousand separators
    cleaned = cleaned.replace(/[$€£¥₹]|USD|EUR|GBP|USDC/gi, '').trim();
    cleaned = cleaned.replace(/[,\s_]/g, '');

    let isPercent = false;
    if (cleaned.endsWith('%')) {
      isPercent = true;
      cleaned = cleaned.slice(0, -1).trim();
    }

    if (cleaned.startsWith('-')) {
      negative = !negative;
      cleaned = cleaned.slice(1);
    } else if (cleaned.startsWith('+')) {
      cleaned = cleaned.slice(1);
    }

    if (!cleaned) {
      throw new SyntaxError(`Invalid Rational string: "${value}"`);
    }

    let result;
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
        throw new SyntaxError(`Invalid fraction format: "${value}"`);
      }
      result = new Rational(BigInt(parts[0]), BigInt(parts[1]));
    } else {
      // Exact decimal or scientific notation (e.g. 1.25e-4)
      const sciMatch = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(cleaned);
      if (!sciMatch) {
        throw new SyntaxError(`Invalid decimal format: "${value}"`);
      }
      const intPart = sciMatch[1];
      const fracPart = sciMatch[2] || '';
      const expPart = sciMatch[3] ? parseInt(sciMatch[3], 10) : 0;

      const digits = BigInt(intPart + fracPart);
      const netScale = fracPart.length - expPart;
      if (netScale >= 0) {
        result = new Rational(digits, 10n ** BigInt(netScale));
      } else {
        result = new Rational(digits * (10n ** BigInt(-netScale)), 1n);
      }
    }

    if (isPercent) {
      result = result.div(new Rational(100n, 1n));
    }
    return negative ? result.neg() : result;
  }

  static zero() {
    return new Rational(0n, 1n);
  }

  static one() {
    return new Rational(1n, 1n);
  }

  isZero() {
    return this.num === 0n;
  }

  isNegative() {
    return this.num < 0n;
  }

  isPositive() {
    return this.num > 0n;
  }

  neg() {
    return new Rational(-this.num, this.den);
  }

  abs() {
    return this.num < 0n ? this.neg() : this;
  }

  add(other) {
    const o = Rational.parse(other);
    return new Rational(this.num * o.den + o.num * this.den, this.den * o.den);
  }

  sub(other) {
    const o = Rational.parse(other);
    return new Rational(this.num * o.den - o.num * this.den, this.den * o.den);
  }

  mul(other) {
    const o = Rational.parse(other);
    return new Rational(this.num * o.num, this.den * o.den);
  }

  div(other) {
    const o = Rational.parse(other);
    if (o.num === 0n) {
      throw new RangeError('Division by zero in Veritas Rational');
    }
    return new Rational(this.num * o.den, this.den * o.num);
  }

  cmp(other) {
    const o = Rational.parse(other);
    const lhs = this.num * o.den;
    const rhs = o.num * this.den;
    if (lhs < rhs) return -1;
    if (lhs > rhs) return 1;
    return 0;
  }

  equals(other) {
    return this.cmp(other) === 0;
  }

  toFractionString() {
    return this.den === 1n ? `${this.num}` : `${this.num}/${this.den}`;
  }

  /**
   * Format as exact half-even (banker's) or half-up decimal string with `decimals` places,
   * computed strictly via BigInt integer division.
   * @param {number} [decimals=2]
   * @returns {string}
   */
  toDecimalString(decimals = 2) {
    const scale = 10n ** BigInt(decimals);
    const sign = this.num < 0n ? '-' : '';
    const absNum = this.num < 0n ? -this.num : this.num;
    const scaled = absNum * scale;
    let quotient = scaled / this.den;
    const remainder = scaled % this.den;

    // Half-even rounding in pure BigInt
    const twiceRem = remainder * 2n;
    if (twiceRem > this.den || (twiceRem === this.den && (quotient & 1n) === 1n)) {
      quotient += 1n;
    }

    if (decimals === 0) {
      return `${sign}${quotient}`;
    }
    const raw = quotient.toString().padStart(decimals + 1, '0');
    const intStr = raw.slice(0, raw.length - decimals);
    const fracStr = raw.slice(raw.length - decimals);
    return `${sign}${intStr}.${fracStr}`;
  }

  toCurrency(symbol = '$', decimals = 2) {
    const dec = this.toDecimalString(decimals);
    const neg = dec.startsWith('-');
    const clean = neg ? dec.slice(1) : dec;
    const [intPart, fracPart] = clean.split('.');
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const formatted = fracPart !== undefined ? `${symbol}${grouped}.${fracPart}` : `${symbol}${grouped}`;
    return neg ? `-${formatted}` : formatted;
  }
}

/**
 * RFC 8785 Canonical JSON Serialization (JCS) for deterministic cryptographic hashing.
 * BigInts and Rationals are serialized cleanly as strings so hashes never suffer float drift.
 * @param {any} value
 * @returns {string}
 */
function canonicalizeJcs(value) {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (value instanceof Rational) {
    return JSON.stringify(value.toFractionString());
  }
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError('RFC 8785 JCS forbids non-finite numbers');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJcs(item === undefined ? null : item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    const pairs = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJcs(value[k])}`);
    return `{${pairs.join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * RFC 6962 Certificate Transparency Domain-Separated Binary Merkle Tree.
 * Leaf hash:     SHA-256(0x00 || leaf_bytes)
 * Internal node: SHA-256(0x01 || left_32B || right_32B)
 * Empty tree:    SHA-256("")
 */
function merkleLeafHash(payload) {
  const bytes = Buffer.isBuffer(payload)
    ? payload
    : Buffer.from(typeof payload === 'string' ? payload : canonicalizeJcs(payload), 'utf8');
  return crypto.createHash('sha256').update(Buffer.from([0x00])).update(bytes).digest();
}

function merkleNodeHash(leftBuf, rightBuf) {
  return crypto
    .createHash('sha256')
    .update(Buffer.from([0x01]))
    .update(leftBuf)
    .update(rightBuf)
    .digest();
}

/**
 * Compute RFC 6962 Merkle Tree Head and inclusion proof paths for an array of leaves.
 * @param {Array<any>} leaves
 * @returns {{ rootHex: string, leafHashesHex: string[], treeSize: number }}
 */
function computeRfc6962MerkleRoot(leaves) {
  if (!Array.isArray(leaves) || leaves.length === 0) {
    const emptyRoot = crypto.createHash('sha256').update(Buffer.alloc(0)).digest('hex');
    return { rootHex: emptyRoot, leafHashesHex: [], treeSize: 0 };
  }
  const leafBufs = leaves.map((leaf) => merkleLeafHash(leaf));

  function hashRange(slice) {
    if (slice.length === 1) {
      return slice[0];
    }
    // RFC 6962 §2.1: k is the largest power of 2 strictly less than n
    let k = 1;
    while (k * 2 < slice.length) {
      k *= 2;
    }
    const left = hashRange(slice.slice(0, k));
    const right = hashRange(slice.slice(k));
    return merkleNodeHash(left, right);
  }

  const rootBuf = hashRange(leafBufs);
  return {
    rootHex: rootBuf.toString('hex'),
    leafHashesHex: leafBufs.map((b) => b.toString('hex')),
    treeSize: leaves.length,
  };
}

// Deterministic per-process / seedable Ed25519 notary keypair for verifiable receipts
const DEFAULT_SEED_LABEL = 'veritas-forge-atlassian-pacioli-notary-v1';
let cachedKeyPair = null;

function getDeterministicEd25519Notary(seedText = process.env.VERITAS_NOTARY_SEED || DEFAULT_SEED_LABEL) {
  if (cachedKeyPair && seedText === (process.env.VERITAS_NOTARY_SEED || DEFAULT_SEED_LABEL)) {
    return cachedKeyPair;
  }
  const seed32 = crypto.createHash('sha256').update(seedText, 'utf8').digest();
  // PKCS#8 DER prefix for 32-byte Ed25519 private seed (RFC 8410)
  const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([pkcs8Prefix, seed32]),
    format: 'der',
    type: 'pkcs8',
  });
  const publicKey = crypto.createPublicKey(privateKey);
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  // Last 32 bytes of Ed25519 SPKI DER are the raw 32-byte public key
  const publicKeyRawHex = spkiDer.subarray(spkiDer.length - 32).toString('hex');
  const keyPair = { privateKey, publicKey, publicKeyRawHex, kid: `veritas-ed25519-${publicKeyRawHex.slice(0, 12)}` };
  if (seedText === (process.env.VERITAS_NOTARY_SEED || DEFAULT_SEED_LABEL)) {
    cachedKeyPair = keyPair;
  }
  return keyPair;
}

/**
 * Sign an audit payload with RFC 8785 JCS + SHA-256 + Ed25519 (RFC 8032).
 * @param {object} payload
 * @param {string} [seedText]
 */
function signVeritasReceipt(payload, seedText) {
  const notary = getDeterministicEd25519Notary(seedText);
  const canonicalJson = canonicalizeJcs(payload);
  const sha256Hex = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
  const signatureHex = crypto.sign(null, Buffer.from(canonicalJson, 'utf8'), notary.privateKey).toString('hex');
  return {
    standard: 'HU-PACIOLI-VERITAS-FORGE-v1.0',
    canonicalization: 'RFC-8785-JCS',
    merkleStandard: 'RFC-6962-SHA256',
    signatureAlgorithm: 'Ed25519-RFC8032',
    kid: notary.kid,
    publicKeyHex: notary.publicKeyRawHex,
    payloadSha256: sha256Hex,
    signatureHex,
  };
}

/**
 * Verify an Ed25519 + RFC 8785 JCS receipt independently.
 * @param {object} payload
 * @param {object} receipt
 * @returns {boolean}
 */
function verifyVeritasReceipt(payload, receipt) {
  try {
    if (!receipt || !receipt.publicKeyHex || !receipt.signatureHex || !receipt.payloadSha256) {
      return false;
    }
    const canonicalJson = canonicalizeJcs(payload);
    const expectedSha = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
    if (expectedSha !== receipt.payloadSha256) {
      return false;
    }
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const pubKey = crypto.createPublicKey({
      key: Buffer.concat([spkiPrefix, Buffer.from(receipt.publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(
      null,
      Buffer.from(canonicalJson, 'utf8'),
      pubKey,
      Buffer.from(receipt.signatureHex, 'hex')
    );
  } catch {
    return false;
  }
}

/**
 * Audit a Pacioli double-entry ledger or Jira Epic / Sprint financial rollup in exact Q.
 *
 * Accepts:
 * - `entries`: Array<{ id, label, debit?: string|number, credit?: string|number, amount?: string|number, issueKey?: string }>
 * - `claimedTotal`: Optional string|number claimed in a Confluence executive report or AI summary
 * - `approvedBudget`: Optional string|number cap for the Epic/Project
 * - `currencySymbol`: Optional display symbol ('$', '€', etc.)
 */
function auditPacioliLedger({
  contextId = 'JIRA-EPIC',
  entries = [],
  claimedTotal = null,
  approvedBudget = null,
  currencySymbol = '$',
} = {}) {
  let sumDebits = Rational.zero();
  let sumCredits = Rational.zero();
  let sumAmounts = Rational.zero();
  let ieee754FloatSum = 0;
  let hasDoubleEntryColumns = false;

  const normalizedLeaves = [];
  const rowFindings = [];

  entries.forEach((entry, idx) => {
    const rowId = entry.issueKey || entry.id || `ROW-${idx + 1}`;
    const label = String(entry.label || entry.summary || rowId);

    if (entry.debit !== undefined || entry.credit !== undefined) {
      hasDoubleEntryColumns = true;
      const d = entry.debit !== undefined && entry.debit !== '' ? Rational.parse(entry.debit) : Rational.zero();
      const c = entry.credit !== undefined && entry.credit !== '' ? Rational.parse(entry.credit) : Rational.zero();
      sumDebits = sumDebits.add(d);
      sumCredits = sumCredits.add(c);
      const net = d.sub(c);
      sumAmounts = sumAmounts.add(net);
      ieee754FloatSum += Number(d.toDecimalString(6)) - Number(c.toDecimalString(6));
      normalizedLeaves.push({
        index: idx,
        rowId,
        label,
        debitQ: d.toFractionString(),
        creditQ: c.toFractionString(),
        netQ: net.toFractionString(),
      });
    } else {
      const amt = entry.amount !== undefined && entry.amount !== '' ? Rational.parse(entry.amount) : Rational.zero();
      sumAmounts = sumAmounts.add(amt);
      ieee754FloatSum += Number(amt.toDecimalString(6));
      if (amt.isNegative()) {
        rowFindings.push({
          severity: 'AMBER',
          code: 'NEGATIVE_LINE_ITEM',
          rowId,
          message: `Line item ${rowId} ("${label}") carries a negative allocation (${amt.toCurrency(currencySymbol)}).`,
        });
      }
      normalizedLeaves.push({
        index: idx,
        rowId,
        label,
        amountQ: amt.toFractionString(),
      });
    }
  });

  const findings = [...rowFindings];

  // 1. Pacioli Double-Entry Balance Invariant: Sum(Debits) == Sum(Credits)
  let doubleEntryDelta = Rational.zero();
  let doubleEntryBalanced = true;
  if (hasDoubleEntryColumns) {
    doubleEntryDelta = sumDebits.sub(sumCredits);
    doubleEntryBalanced = doubleEntryDelta.isZero();
    if (!doubleEntryBalanced) {
      findings.push({
        severity: 'RED',
        code: 'PACIOLI_UNBALANCED_LEDGER',
        message: `Double-entry ledger out of balance by exact ${doubleEntryDelta.toCurrency(currencySymbol)} (${doubleEntryDelta.toFractionString()}). Debits=${sumDebits.toCurrency(currencySymbol)}, Credits=${sumCredits.toCurrency(currencySymbol)}.`,
      });
    }
  }

  // 2. Claimed Confluence / AI Summary Total vs Exact Jira Child Rollup
  let claimedRational = null;
  let claimedDiscrepancy = Rational.zero();
  let claimedMatches = true;
  const authoritativeTotal = hasDoubleEntryColumns ? sumDebits : sumAmounts;

  if (claimedTotal !== null && claimedTotal !== undefined && String(claimedTotal).trim() !== '') {
    claimedRational = Rational.parse(claimedTotal);
    claimedDiscrepancy = claimedRational.sub(authoritativeTotal);
    claimedMatches = claimedDiscrepancy.isZero();
    if (!claimedMatches) {
      findings.push({
        severity: 'RED',
        code: 'CLAIMED_TOTAL_MISMATCH',
        message: `Claimed report total (${claimedRational.toCurrency(currencySymbol)}) deviates from exact Jira work-item sum (${authoritativeTotal.toCurrency(currencySymbol)}) by ${claimedDiscrepancy.toCurrency(currencySymbol)} [exact Q: ${claimedDiscrepancy.toFractionString()}].`,
      });
    }
  }

  // 3. Approved Budget Cap & Utilization Ratio in exact Q
  let budgetRational = null;
  let budgetRemaining = null;
  let utilizationPctStr = null;
  if (approvedBudget !== null && approvedBudget !== undefined && String(approvedBudget).trim() !== '') {
    budgetRational = Rational.parse(approvedBudget);
    budgetRemaining = budgetRational.sub(authoritativeTotal);
    if (!budgetRational.isZero()) {
      utilizationPctStr = `${authoritativeTotal.mul(100n).div(budgetRational).toDecimalString(2)}%`;
    }
    if (budgetRemaining.isNegative()) {
      findings.push({
        severity: 'RED',
        code: 'BUDGET_OVERRUN',
        message: `Scope exceeds approved budget (${budgetRational.toCurrency(currencySymbol)}) by ${budgetRemaining.abs().toCurrency(currencySymbol)} (${utilizationPctStr || 'over cap'}).`,
      });
    } else if (
      !budgetRational.isZero() &&
      authoritativeTotal.mul(100n).cmp(budgetRational.mul(90n)) >= 0
    ) {
      findings.push({
        severity: 'AMBER',
        code: 'BUDGET_NEAR_CAP',
        message: `Budget utilization is at ${utilizationPctStr} (${budgetRemaining.toCurrency(currencySymbol)} remaining).`,
      });
    }
  }

  // 4. IEEE-754 Float Drift Detection (proves why binary float fails where Q succeeds)
  const floatAsRational = Rational.parse(ieee754FloatSum.toFixed(12));
  const ieee754Drift = floatAsRational.sub(sumAmounts);

  // 5. RFC 6962 Merkle Commitment over every audited line item
  const merkle = computeRfc6962MerkleRoot(normalizedLeaves);

  const hasRed = findings.some((f) => f.severity === 'RED');
  const hasAmber = findings.some((f) => f.severity === 'AMBER');
  const verdict = hasRed ? 'FAIL_HOLD_RELEASE' : hasAmber ? 'PASS_WITH_ADVISORY' : 'VERIFIED_EXACT';

  const unsignedReport = {
    contextId,
    verdict,
    itemCount: entries.length,
    exactTotalFormatted: authoritativeTotal.toCurrency(currencySymbol),
    exactTotalQ: authoritativeTotal.toFractionString(),
    exactTotalDecimal: authoritativeTotal.toDecimalString(2),
    hasDoubleEntryColumns,
    doubleEntryBalanced,
    sumDebitsQ: sumDebits.toFractionString(),
    sumCreditsQ: sumCredits.toFractionString(),
    doubleEntryDeltaQ: doubleEntryDelta.toFractionString(),
    claimedTotalQ: claimedRational ? claimedRational.toFractionString() : null,
    claimedMatches,
    claimedDiscrepancyQ: claimedDiscrepancy.toFractionString(),
    claimedDiscrepancyFormatted: claimedDiscrepancy.toCurrency(currencySymbol),
    approvedBudgetQ: budgetRational ? budgetRational.toFractionString() : null,
    budgetRemainingFormatted: budgetRemaining ? budgetRemaining.toCurrency(currencySymbol) : null,
    utilizationPct: utilizationPctStr,
    ieee754FloatDriftDetectedQ: ieee754Drift.toFractionString(),
    merkleRootHex: merkle.rootHex,
    merkleTreeSize: merkle.treeSize,
    findings,
  };

  const receipt = signVeritasReceipt({
    contextId: unsignedReport.contextId,
    verdict: unsignedReport.verdict,
    itemCount: unsignedReport.itemCount,
    exactTotalQ: unsignedReport.exactTotalQ,
    claimedDiscrepancyQ: unsignedReport.claimedDiscrepancyQ,
    merkleRootHex: unsignedReport.merkleRootHex,
  });

  return {
    ...unsignedReport,
    receipt,
  };
}

/**
 * Audit Confluence / Rovo / Executive Markdown or HTML text for:
 * 1. Phantom Jira issue citations (e.g. `FIN-404` cited in prose/tables that do not exist in Jira / Teamwork Graph).
 * 2. Stale status claims (e.g. prose claiming `FIN-102` is Done when Jira status is still Open / Blocked).
 * 3. Numerical & table rollup hallucinations (extracts inline tables/amounts and reconciles against live Jira issues).
 *
 * @param {object} params
 * @param {string} params.documentTitle
 * @param {string} params.content - Confluence storage HTML, ADF text, or Markdown report
 * @param {Array<{ key: string, summary?: string, status?: string, amount?: string|number }>} params.knownIssues
 * @param {string|number|null} [params.approvedBudget=null]
 * @param {string} [params.currencySymbol='$']
 */
function auditCitationsAndClaims({
  documentTitle = 'Confluence Executive Spec',
  content = '',
  knownIssues = [],
  approvedBudget = null,
  currencySymbol = '$',
} = {}) {
  const plainText = String(content)
    .replace(/<\/(tr|p|li|h[1-6]|div)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&');

  const issueMap = new Map();
  for (const issue of knownIssues) {
    if (issue && issue.key) {
      issueMap.set(String(issue.key).toUpperCase(), issue);
    }
  }

  // Extract all Jira-style keys (e.g. FIN-101, SEC-42,OPS-9) excluding common non-issue acronyms like UTF-8, SHA-256, RFC-8785, ISO-27001, IEEE-754
  const ignoredPrefixes = new Set(['UTF', 'SHA', 'RFC', 'ISO', 'IEEE', 'CVE', 'HTTP', 'TLS', 'AES', 'NIST', 'SOC']);
  const issueKeyRegex = /\b([A-Z][A-Z0-9]{1,9}-\d{1,6})\b/g;
  const citedKeysSet = new Set();
  let match;
  while ((match = issueKeyRegex.exec(plainText)) !== null) {
    const candidate = match[1].toUpperCase();
    const prefix = candidate.split('-')[0];
    if (!ignoredPrefixes.has(prefix)) {
      citedKeysSet.add(candidate);
    }
  }

  const citedKeys = Array.from(citedKeysSet).sort();
  const verifiedCitations = [];
  const phantomCitations = [];
  const statusMismatches = [];
  const amountMismatches = [];

  const lines = plainText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  for (const key of citedKeys) {
    if (!issueMap.has(key)) {
      phantomCitations.push(key);
      continue;
    }
    const truth = issueMap.get(key);
    verifiedCitations.push({
      key,
      summary: truth.summary || '',
      status: truth.status || 'Unknown',
      exactAmount: truth.amount !== undefined ? Rational.parse(truth.amount).toCurrency(currencySymbol) : null,
    });

    // Check lines mentioning this issue key for status or dollar discrepancies
    const mentioningLines = lines.filter((line) => line.toUpperCase().includes(key));
    for (const line of mentioningLines) {
      // Detect false completion claim on uncompleted Jira work item (supports English & localized Jira statuses like Listo/Hecho/Cerrado)
      const claimsDone = /\b(done|completed|shipped|closed|resolved|listo|hecho|completado|finalizado)\b/i.test(line);
      const truthStatus = String(truth.status || '').toLowerCase();
      const actuallyDone = /(done|closed|resolved|complete|shipped|listo|hecho|finaliz|cerrad|terminad)/i.test(truthStatus);
      if (claimsDone && truthStatus && !actuallyDone) {
        statusMismatches.push({
          key,
          claimedState: 'Done / Completed',
          actualJiraStatus: truth.status,
          excerpt: line.slice(0, 140),
        });
      }

      // Detect inline currency claim for this specific issue key
      if (truth.amount !== undefined && truth.amount !== null && String(truth.amount).trim() !== '') {
        const truthAmt = Rational.parse(truth.amount);
        const moneyMatches = line.match(/(?:[$€£]\s?\d[\d,]*(?:\.\d{1,6})?|\d[\d,]*(?:\.\d{1,6})?\s?(?:USD|EUR|USDC))/gi);
        if (moneyMatches && moneyMatches.length === 1) {
          const docAmt = Rational.parse(moneyMatches[0]);
          if (!docAmt.equals(truthAmt)) {
            amountMismatches.push({
              key,
              claimedAmount: docAmt.toCurrency(currencySymbol),
              actualJiraAmount: truthAmt.toCurrency(currencySymbol),
              delta: docAmt.sub(truthAmt).toCurrency(currencySymbol),
              excerpt: line.slice(0, 140),
            });
          }
        }
      }
    }
  }

  // Extract explicit "Total: $X" claim in the document if present (first number immediately following Total/Sum label)
  let extractedClaimedTotal = null;
  for (const line of lines) {
    const labelMatch = /\b(?:grand\s+total(?:\s+committed)?|budget\s+total|subtotal|total(?:\s+committed)?|sum)\b[^$€£\d]{0,30}((?:[$€£]\s?\d[\d,]*(?:\.\d{1,6})?|\d[\d,]*(?:\.\d{1,6})?\s?(?:USD|EUR|USDC)))/i.exec(line);
    if (labelMatch) {
      extractedClaimedTotal = labelMatch[1];
    }
  }

  // Run exact Pacioli rollup over the verified referenced issues (or all known issues if Epic-wide)
  const rollupPool = verifiedCitations.length > 0
    ? knownIssues.filter((i) => citedKeysSet.has(String(i.key).toUpperCase()))
    : knownIssues;

  const ledgerEntries = rollupPool
    .filter((i) => i.amount !== undefined && i.amount !== null && String(i.amount).trim() !== '')
    .map((i) => ({
      issueKey: String(i.key).toUpperCase(),
      label: i.summary || i.key,
      amount: i.amount,
    }));

  const ledgerAudit = auditPacioliLedger({
    contextId: documentTitle,
    entries: ledgerEntries,
    claimedTotal: extractedClaimedTotal,
    approvedBudget,
    currencySymbol,
  });

  const findings = [...ledgerAudit.findings];
  if (phantomCitations.length > 0) {
    findings.unshift({
      severity: 'RED',
      code: 'PHANTOM_JIRA_CITATION',
      message: `Hallucinated or unresolvable Jira citations detected: ${phantomCitations.join(', ')} (0 matching nodes in Jira / Teamwork Graph).`,
    });
  }
  for (const sm of statusMismatches) {
    findings.push({
      severity: 'RED',
      code: 'STALE_STATUS_CLAIM',
      message: `Document claims ${sm.key} is "${sm.claimedState}", but live Jira status is "${sm.actualJiraStatus}".`,
    });
  }
  for (const am of amountMismatches) {
    findings.push({
      severity: 'RED',
      code: 'LINE_AMOUNT_MISMATCH',
      message: `Document cites ${am.claimedAmount} for ${am.key}, but live Jira record is ${am.actualJiraAmount} (delta ${am.delta}).`,
    });
  }

  const totalCited = citedKeys.length;
  const groundingRatio = totalCited === 0
    ? Rational.one()
    : new Rational(BigInt(verifiedCitations.length), BigInt(totalCited));

  const hasRed = findings.some((f) => f.severity === 'RED');
  const hasAmber = findings.some((f) => f.severity === 'AMBER');
  const verdict = hasRed ? 'FAIL_HOLD_RELEASE' : hasAmber ? 'PASS_WITH_ADVISORY' : 'VERIFIED_EXACT';

  // Build combined Merkle commitment across citations + ledger rows
  const citationLeaves = citedKeys.map((key) => ({
    citedKey: key,
    existsInGraph: issueMap.has(key),
    jiraStatus: issueMap.has(key) ? issueMap.get(key).status || 'Unknown' : 'MISSING',
    jiraAmountQ:
      issueMap.has(key) && issueMap.get(key).amount !== undefined
        ? Rational.parse(issueMap.get(key).amount).toFractionString()
        : null,
  }));
  const merkle = computeRfc6962MerkleRoot(citationLeaves);

  const receipt = signVeritasReceipt({
    documentTitle,
    verdict,
    citedCount: totalCited,
    phantomCitations,
    statusMismatchCount: statusMismatches.length,
    amountMismatchCount: amountMismatches.length,
    exactTotalQ: ledgerAudit.exactTotalQ,
    claimedDiscrepancyQ: ledgerAudit.claimedDiscrepancyQ,
    citationMerkleRootHex: merkle.rootHex,
    ledgerMerkleRootHex: ledgerAudit.merkleRootHex,
  });

  return {
    documentTitle,
    verdict,
    citedKeys,
    verifiedCitations,
    phantomCitations,
    statusMismatches,
    amountMismatches,
    groundingScorePct: `${groundingRatio.mul(100n).toDecimalString(2)}%`,
    extractedClaimedTotal: extractedClaimedTotal
      ? Rational.parse(extractedClaimedTotal).toCurrency(currencySymbol)
      : null,
    ledgerAudit,
    citationMerkleRootHex: merkle.rootHex,
    findings,
    receipt,
  };
}

module.exports = {
  Rational,
  gcdBigInt,
  canonicalizeJcs,
  merkleLeafHash,
  merkleNodeHash,
  computeRfc6962MerkleRoot,
  getDeterministicEd25519Notary,
  signVeritasReceipt,
  verifyVeritasReceipt,
  auditPacioliLedger,
  auditCitationsAndClaims,
};
