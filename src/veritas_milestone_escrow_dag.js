'use strict';

const crypto = require('node:crypto');

// HU-VERITAS-MILESTONE-ESCROW-DAG v1.0 — Pure Node.js 24 Zero-Float Engine
const SCHEMA_VERSION = 'HU-VERITAS-MILESTONE-ESCROW-DAG/1.0';
const SIG_DOMAIN = 'HU-VERITAS-MILESTONE-ESCROW-DAG-v1-ED25519:';
const LEAF_NAMES = Object.freeze([
  'spec_seal', 'multicurrency_ledger', 'teamwork_graph_dag',
  'sanctuary_secret_scan', 'governance_gates', 'escrow_tranches', 'verdict_summary'
]);
const DEFAULT_TRANCHES = Object.freeze([
  Object.freeze({ name: 'engineering_delivery', share: '1/2' }),
  Object.freeze({ name: 'qa_security_reserve', share: '1/4' }),
  Object.freeze({ name: 'compliance_operations', share: '1/4' })
]);
const DONE_SET = new Set(['done', 'closed', 'resolved', 'completed', 'approved', 'verified']);
const SYMBOL_TO_ISO = Object.freeze({
  $: new Set(['USD', 'USDC', 'CAD', 'AUD', 'SGD', 'HKD', 'NZD', 'MXN']),
  '€': new Set(['EUR']), '£': new Set(['GBP']), '¥': new Set(['JPY', 'CNY'])
});

const MAX_BIT_CAP_HEX_CHARS = 1024, MAX_PARSE_LEN = 2048, MAX_FRAC_DIGITS = 512;
const MAX_JCS_DEPTH = 64, MAX_JCS_VISITS = 65536;
const MAX_DAG_NODES = 4096, MAX_DAG_EDGES = 32768, MAX_LEDGER_ITEMS = 4096, MAX_SANCTUARY_CHARS = 2000000;

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const utf16Cmp = (a, b) => (a < b ? -1 : (a > b ? 1 : 0));

function assertWellFormedString(s, label) {
  if (typeof s !== 'string') throw new TypeError(`${label || 'VALUE'}_NOT_STRING`);
  if (typeof s.isWellFormed === 'function' && !s.isWellFormed()) throw new TypeError(`${label || 'VALUE'}_LONE_SURROGATE`);
}

function assertSafeContainer(o) {
  if (o === null || typeof o !== 'object') return;
  if (
    o instanceof Number || o instanceof String || o instanceof Boolean || Buffer.isBuffer(o) ||
    ArrayBuffer.isView(o) || o instanceof ArrayBuffer || o instanceof Date || o instanceof RegExp ||
    o instanceof Map || o instanceof Set || o instanceof WeakMap || o instanceof WeakSet || o instanceof Promise
  ) throw new TypeError('UNSAFE_CONTAINER_TYPE');
  let proto, syms, names;
  try {
    proto = Object.getPrototypeOf(o); syms = Object.getOwnPropertySymbols(o); names = Object.getOwnPropertyNames(o);
  } catch (_e) { throw new TypeError('UNSAFE_METADATA_DESCRIPTOR'); }
  const isArr = Array.isArray(o);
  if (!isArr && proto !== Object.prototype && proto !== null) throw new TypeError('UNSAFE_OBJECT_PROTOTYPE');
  if (isArr && proto !== Array.prototype) throw new TypeError('UNSAFE_ARRAY_PROTOTYPE');
  if (syms.length > 0) throw new TypeError('UNSAFE_SYMBOL_PROPERTY');
  for (let i = 0; i < names.length; i += 1) {
    const k = names[i];
    if (k === 'toJSON') throw new TypeError('UNSAFE_TOJSON_HOOK');
    if (isArr && k !== 'length') {
      if (!/^(?:0|[1-9]\d*)$/.test(k)) throw new TypeError('UNSAFE_NON_INDEX_ARRAY_PROP');
      if (BigInt(k) >= BigInt(o.length)) throw new TypeError('UNSAFE_ARRAY_INDEX_BOUNDS');
    }
    let desc;
    try { desc = Object.getOwnPropertyDescriptor(o, k); } catch (_e) { throw new TypeError('UNSAFE_METADATA_DESCRIPTOR'); }
    if (!desc || typeof desc.get === 'function' || typeof desc.set === 'function') throw new TypeError('UNSAFE_METADATA_DESCRIPTOR');
    if (!isArr && !desc.enumerable) throw new TypeError('UNSAFE_NON_ENUMERABLE_PROP');
  }
}

function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  const names = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < names.length; i += 1) {
    const val = obj[names[i]];
    if (val !== null && typeof val === 'object') deepFreeze(val);
  }
  return Object.freeze(obj);
}

function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  while (y !== 0n) { const r = x % y; x = y; y = r; }
  return x;
}

function assertBigIntBitCap(x, capHexChars) {
  const limit = capHexChars || MAX_BIT_CAP_HEX_CHARS, abs = x < 0n ? -x : x;
  if (abs > 0n && abs.toString(16).length > limit) throw new RangeError('RATIONAL_BIT_CAP_EXCEEDED');
}

const sha256HexUtf8 = (str) => crypto.createHash('sha256').update(str, 'utf8').digest('hex');
const shortKeyHash = (str) => sha256HexUtf8(String(str)).slice(0, 8);
const decodeHexFixed = (s, n) => (typeof s === 'string' && s.length === n * 2 && /^[0-9a-f]+$/.test(s) ? Buffer.from(s, 'hex') : null);
const safeDigestEqual32 = (a, b) => Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.length === 32 && b.length === 32 && crypto.timingSafeEqual(a, b);

// 1. Pillar 1: RationalQ (Exact BigInt Rational Arithmetic, ZERO Floats)
const RQ_STORE = new WeakMap(), RQ_INSTANCES = new WeakSet();
const unwrapRQ = (x) => (RQ_INSTANCES.has(x) ? x : RationalQ.parse(x));

class RationalQ {
  constructor(num, den = 1n) {
    if (typeof num !== 'bigint' || typeof den !== 'bigint') throw new TypeError('RATIONAL_REQUIRES_BIGINT');
    if (den === 0n) throw new RangeError('RATIONAL_DIVISION_BY_ZERO');
    let n = num, d = den;
    if (d < 0n) { n = -n; d = -d; }
    if (n === 0n) { d = 1n; } else {
      assertBigIntBitCap(n, MAX_BIT_CAP_HEX_CHARS * 2 + 2);
      assertBigIntBitCap(d, MAX_BIT_CAP_HEX_CHARS * 2 + 2);
      const g = gcdBigInt(n, d);
      if (g > 1n) { n /= g; d /= g; }
    }
    assertBigIntBitCap(n, MAX_BIT_CAP_HEX_CHARS);
    assertBigIntBitCap(d, MAX_BIT_CAP_HEX_CHARS);
    RQ_STORE.set(this, Object.freeze({ num: n, den: d }));
    RQ_INSTANCES.add(this);
    Object.defineProperties(this, {
      num: { value: n, writable: false, enumerable: true, configurable: false },
      den: { value: d, writable: false, enumerable: true, configurable: false }
    });
    Object.freeze(this);
  }

  static isRationalQ(v) { return RQ_INSTANCES.has(v); }

  static parseWithMeta(val) {
    if (RQ_INSTANCES.has(val)) return { value: val, currencySymbol: null, isPercent: false };
    if (val === null || val === undefined || typeof val === 'boolean') throw new TypeError('RATIONAL_INVALID_TYPE');
    if (val instanceof Number || val instanceof String || val instanceof Boolean) throw new TypeError('RATIONAL_BOXED_PRIMITIVE_REJECTED');
    if (typeof val === 'bigint') return { value: new RationalQ(val, 1n), currencySymbol: null, isPercent: false };
    if (typeof val === 'number') {
      if (Object.is(val, -0) || !Number.isSafeInteger(val)) throw new TypeError('RATIONAL_FLOAT_OR_UNSAFE_NUMBER_REJECTED');
      return { value: new RationalQ(BigInt(val), 1n), currencySymbol: null, isPercent: false };
    }
    if (typeof val !== 'string') throw new TypeError('RATIONAL_UNSUPPORTED_INPUT');
    assertWellFormedString(val, 'RATIONAL_STRING');
    if (val.length > MAX_PARSE_LEN) throw new RangeError('RATIONAL_PARSE_STRING_TOO_LONG');

    let s = val.trim(), neg = false, hadParens = false, currencySymbol = null, isPercent = false;
    if (s.length === 0) throw new SyntaxError('RATIONAL_EMPTY_STRING');
    if (s.startsWith('(') && s.endsWith(')')) {
      hadParens = true; neg = true; s = s.slice(1, -1).trim();
      if (s.length === 0 || s.startsWith('+') || s.startsWith('-') || s.startsWith('(')) throw new SyntaxError('RATIONAL_INVALID_ACCOUNTING_PARENS');
    }
    const symMatch = /^[€$£¥]/.exec(s);
    if (symMatch) { currencySymbol = symMatch[0]; s = s.slice(1).trim(); }
    if (!hadParens && (s.startsWith('+') || s.startsWith('-'))) {
      if (s.startsWith('-')) neg = !neg;
      s = s.slice(1).trim();
    } else if (hadParens && (s.startsWith('+') || s.startsWith('-'))) {
      throw new SyntaxError('RATIONAL_HYBRID_SIGN_REJECTED');
    }
    if (!currencySymbol) {
      const symAfter = /^[€$£¥]/.exec(s);
      if (symAfter) { currencySymbol = symAfter[0]; s = s.slice(1).trim(); }
    }
    if (s.endsWith('%')) {
      if (currencySymbol !== null) throw new SyntaxError('RATIONAL_CURRENCY_PERCENT_CONFLICT');
      isPercent = true; s = s.slice(0, -1).trim();
    }
    if (s.length === 0) throw new SyntaxError('RATIONAL_MISSING_DIGITS');

    if (s.includes('/')) {
      if (currencySymbol !== null || isPercent || s.includes(',')) throw new SyntaxError('RATIONAL_FRACTION_MODIFIER_CONFLICT');
      const parts = s.split('/');
      if (parts.length !== 2) throw new SyntaxError('RATIONAL_INVALID_FRACTION');
      const pStr = parts[0].trim(), qStr = parts[1].trim();
      if (!/^\d+$/.test(pStr) || !/^\d+$/.test(qStr)) throw new SyntaxError('RATIONAL_INVALID_FRACTION_DIGITS');
      let pBig = BigInt(pStr);
      const qBig = BigInt(qStr);
      if (qBig === 0n) throw new RangeError('RATIONAL_DIVISION_BY_ZERO');
      if (neg) pBig = -pBig;
      return { value: new RationalQ(pBig, qBig), currencySymbol: null, isPercent: false };
    }

    if (/[eE]/.test(s)) throw new SyntaxError('RATIONAL_SCIENTIFIC_NOTATION_REJECTED');
    const dotParts = s.split('.');
    if (dotParts.length > 2) throw new SyntaxError('RATIONAL_MULTIPLE_DECIMALS');
    let intPart = dotParts[0];
    const fracPart = dotParts.length === 2 ? dotParts[1] : '';
    if (intPart.includes(',')) {
      if (!/^\d{1,3}(?:,\d{3})+$/.test(intPart)) throw new SyntaxError('RATIONAL_INVALID_THOUSANDS_GROUPING');
      intPart = intPart.replace(/,/g, '');
    } else if (!/^\d+$/.test(intPart)) throw new SyntaxError('RATIONAL_INVALID_INTEGER_PART');
    if (dotParts.length === 2) {
      if (fracPart.length === 0 || !/^\d+$/.test(fracPart)) throw new SyntaxError('RATIONAL_INVALID_FRACTIONAL_PART');
      if (fracPart.length > MAX_FRAC_DIGITS) throw new RangeError('RATIONAL_FRACTION_DIGITS_EXCEEDED');
    }
    let numBig = BigInt(intPart + fracPart);
    if (neg && numBig !== 0n) numBig = -numBig;
    return { value: new RationalQ(numBig, 10n ** (BigInt(fracPart.length) + (isPercent ? 2n : 0n))), currencySymbol, isPercent };
  }

  static parse(val) { return RationalQ.parseWithMeta(val).value; }

  add(other) {
    const a = RQ_STORE.get(this), b = RQ_STORE.get(unwrapRQ(other));
    assertBigIntBitCap(a.num, MAX_BIT_CAP_HEX_CHARS); assertBigIntBitCap(b.num, MAX_BIT_CAP_HEX_CHARS);
    const g = gcdBigInt(a.den, b.den), ad = a.den / g;
    return new RationalQ(a.num * (b.den / g) + b.num * ad, ad * b.den);
  }

  sub(other) { return this.add(unwrapRQ(other).neg()); }

  mul(other) {
    const a = RQ_STORE.get(this), b = RQ_STORE.get(unwrapRQ(other));
    if (a.num === 0n || b.num === 0n) return RationalQ.ZERO;
    const g1 = gcdBigInt(a.num, b.den), g2 = gcdBigInt(b.num, a.den);
    return new RationalQ((a.num / g1) * (b.num / g2), (a.den / g2) * (b.den / g1));
  }

  div(other) {
    const b = RQ_STORE.get(unwrapRQ(other));
    if (b.num === 0n) throw new RangeError('RATIONAL_DIVISION_BY_ZERO');
    return this.mul(new RationalQ(b.den, b.num));
  }

  abs() { const a = RQ_STORE.get(this); return a.num < 0n ? new RationalQ(-a.num, a.den) : this; }
  neg() { const a = RQ_STORE.get(this); return a.num === 0n ? this : new RationalQ(-a.num, a.den); }

  cmp(other) {
    const a = RQ_STORE.get(this), b = RQ_STORE.get(unwrapRQ(other));
    if (a.num === b.num && a.den === b.den) return 0;
    const lhs = a.num * b.den, rhs = b.num * a.den;
    return lhs < rhs ? -1 : (lhs > rhs ? 1 : 0);
  }

  equals(other) { const a = RQ_STORE.get(this), b = RQ_STORE.get(unwrapRQ(other)); return a.num === b.num && a.den === b.den; }
  isZero() { return RQ_STORE.get(this).num === 0n; }
  isNegative() { return RQ_STORE.get(this).num < 0n; }
  toFractionString() { const a = RQ_STORE.get(this); return `${a.num.toString()}/${a.den.toString()}`; }

  toDecimalString(scaleInt = 2) {
    if (typeof scaleInt !== 'number' || Object.is(scaleInt, -0) || !Number.isSafeInteger(scaleInt) || scaleInt < 0 || scaleInt > 36) {
      throw new RangeError('RATIONAL_INVALID_DECIMAL_SCALE');
    }
    const { num, den } = RQ_STORE.get(this), absN = num < 0n ? -num : num, scaled = absN * (10n ** BigInt(scaleInt));
    let q = scaled / den;
    const twiceRem = (scaled % den) << 1n;
    if (twiceRem > den || (twiceRem === den && (q & 1n) === 1n)) q += 1n;
    const sign = num < 0n && q > 0n ? '-' : '';
    if (scaleInt === 0) return `${sign}${q.toString()}`;
    const padded = q.toString().padStart(scaleInt + 1, '0'), cut = padded.length - scaleInt;
    return `${sign}${padded.slice(0, cut)}.${padded.slice(cut)}`;
  }

  toString() { return this.toFractionString(); }
}

RationalQ.ZERO = new RationalQ(0n, 1n);
RationalQ.ONE = new RationalQ(1n, 1n);
Object.freeze(RationalQ.prototype);
Object.freeze(RationalQ);

const formatAmountPair = (rq, scale = 2) => Object.freeze({ rat: rq.toFractionString(), dec: rq.toDecimalString(scale) });
const makeFinding = (code, target, detail) => Object.freeze({ code: String(code), target: String(target), detail: String(detail) });
const sortFindings = (list) => list.slice().sort((a, b) => utf16Cmp(a.code, b.code) || utf16Cmp(a.target, b.target) || utf16Cmp(a.detail, b.detail));

// 2. Pillar 2: Multi-Currency Jira Epic & Luca Pacioli Ledger Reconciliation
function normalizeCurrencyCode(code, label) {
  assertWellFormedString(code, label || 'CURRENCY');
  const norm = code.trim().toUpperCase();
  if (!/^[A-Z]{3,6}$/.test(norm)) throw new RangeError(`INVALID_CURRENCY_CODE:${norm}`);
  return norm;
}

function parseBaseAmountWithSymbolCheck(raw, baseCcy, findingsArr, targetKey, fieldLabel) {
  const m = RationalQ.parseWithMeta(raw);
  if (m.currencySymbol && !SYMBOL_TO_ISO[m.currencySymbol].has(baseCcy)) {
    findingsArr.push(makeFinding('CURRENCY_SYMBOL_MISMATCH', targetKey, `${fieldLabel} symbol ${m.currencySymbol} conflicts with ${baseCcy}`));
  }
  return m.value;
}

function reconcileMultiCurrencyEpic(cfg) {
  if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) throw new TypeError('LEDGER_CONFIG_MUST_BE_OBJECT');
  assertSafeContainer(cfg);
  const epicKey = hasOwn(cfg, 'epicKey') ? cfg.epicKey : undefined;
  const baseCurrency = hasOwn(cfg, 'baseCurrency') ? cfg.baseCurrency : undefined;
  const fxRatesToBase = hasOwn(cfg, 'fxRatesToBase') ? cfg.fxRatesToBase : undefined;
  const workItems = hasOwn(cfg, 'workItems') ? cfg.workItems : undefined;
  const approvedBudgetBase = hasOwn(cfg, 'approvedBudgetBase') ? cfg.approvedBudgetBase : undefined;
  const claimedExecutiveTotalBase = hasOwn(cfg, 'claimedExecutiveTotalBase') ? cfg.claimedExecutiveTotalBase : undefined;

  assertWellFormedString(epicKey, 'EPIC_KEY');
  const cleanEpicKey = epicKey.trim();
  if (cleanEpicKey.length === 0 || cleanEpicKey.length > 128) throw new RangeError('INVALID_EPIC_KEY');
  const baseCcy = normalizeCurrencyCode(baseCurrency, 'BASE_CURRENCY');
  if (fxRatesToBase === null || typeof fxRatesToBase !== 'object' || Array.isArray(fxRatesToBase)) throw new TypeError('FX_RATES_MUST_BE_OBJECT');
  assertSafeContainer(fxRatesToBase);

  const fxMap = Object.create(null), rawFxKeys = Object.keys(fxRatesToBase);
  for (let i = 0; i < rawFxKeys.length; i += 1) {
    const rk = rawFxKeys[i], ccy = normalizeCurrencyCode(rk, 'FX_CURRENCY');
    if (hasOwn(fxMap, ccy)) throw new RangeError(`DUPLICATE_FX_CURRENCY_KEY:${ccy}`);
    const rateQ = RationalQ.parse(fxRatesToBase[rk]);
    if (rateQ.isZero() || rateQ.isNegative()) throw new RangeError(`INVALID_FX_RATE:${ccy}`);
    fxMap[ccy] = rateQ;
  }
  if (hasOwn(fxMap, baseCcy)) {
    if (!fxMap[baseCcy].equals(RationalQ.ONE)) throw new RangeError(`BASE_CURRENCY_FX_MUST_BE_ONE:${baseCcy}`);
  } else fxMap[baseCcy] = RationalQ.ONE;

  if (!Array.isArray(workItems)) throw new TypeError('WORK_ITEMS_MUST_BE_ARRAY');
  assertSafeContainer(workItems);
  if (workItems.length === 0 || workItems.length > MAX_LEDGER_ITEMS) throw new RangeError('INVALID_WORK_ITEMS_COUNT');

  const findings = [];
  let hasPacioli = false, hasCost = false;
  for (let i = 0; i < workItems.length; i += 1) {
    const item = workItems[i];
    if (item === null || typeof item !== 'object' || Array.isArray(item)) throw new TypeError(`WORK_ITEM_NOT_OBJECT:${i}`);
    assertSafeContainer(item);
    if ((hasOwn(item, 'debit') && item.debit !== undefined) || (hasOwn(item, 'credit') && item.credit !== undefined)) hasPacioli = true;
    if ((hasOwn(item, 'amount') && item.amount !== undefined) || (hasOwn(item, 'cost') && item.cost !== undefined)) hasCost = true;
  }
  if (hasPacioli === hasCost) throw new TypeError('INVALID_OR_MIXED_LEDGER_ROW_SCHEMA');

  const mode = hasPacioli ? 'pacioli_double_entry' : 'work_item_rollup';
  let sumDebitsBase = RationalQ.ZERO, sumCreditsBase = RationalQ.ZERO, sumMilestoneDebitsBase = RationalQ.ZERO, sumRollupBase = RationalQ.ZERO;
  let hasExplicitMilestoneFlags = false, hadMissingFx = false;
  const lineSummaries = [], usedCurrencies = new Set([baseCcy]), seenRowIds = new Set();

  for (let i = 0; i < workItems.length; i += 1) {
    const item = workItems[i];
    let rowId = `row_${i}`;
    if (hasOwn(item, 'id') && item.id !== undefined) { assertWellFormedString(item.id, 'ROW_ID'); rowId = item.id.trim(); }
    else if (hasOwn(item, 'key') && item.key !== undefined) { assertWellFormedString(item.key, 'ROW_ID'); rowId = item.key.trim(); }
    if (rowId.length === 0) throw new RangeError(`EMPTY_WORK_ITEM_ID:${i}`);
    if (seenRowIds.has(rowId)) findings.push(makeFinding('DUPLICATE_LEDGER_ROW_ID', rowId, 'Duplicate workItem identifier in epic ledger'));
    seenRowIds.add(rowId);

    const ccy = normalizeCurrencyCode(hasOwn(item, 'currency') && item.currency !== undefined ? item.currency : baseCcy, 'ITEM_CURRENCY');
    usedCurrencies.add(ccy);
    if (!hasOwn(fxMap, ccy)) {
      hadMissingFx = true;
      findings.push(makeFinding('MISSING_FX_RATE', rowId, `Missing fxRatesToBase entry for currency ${ccy}`));
      continue;
    }
    const rate = fxMap[ccy];
    if (mode === 'pacioli_double_entry') {
      const debMeta = hasOwn(item, 'debit') && item.debit !== undefined ? RationalQ.parseWithMeta(item.debit) : { value: RationalQ.ZERO, currencySymbol: null };
      const credMeta = hasOwn(item, 'credit') && item.credit !== undefined ? RationalQ.parseWithMeta(item.credit) : { value: RationalQ.ZERO, currencySymbol: null };
      if (debMeta.currencySymbol && !SYMBOL_TO_ISO[debMeta.currencySymbol].has(ccy)) findings.push(makeFinding('CURRENCY_SYMBOL_MISMATCH', rowId, `Symbol ${debMeta.currencySymbol} conflicts with ${ccy}`));
      if (credMeta.currencySymbol && !SYMBOL_TO_ISO[credMeta.currencySymbol].has(ccy)) findings.push(makeFinding('CURRENCY_SYMBOL_MISMATCH', rowId, `Symbol ${credMeta.currencySymbol} conflicts with ${ccy}`));
      if (debMeta.value.isNegative() || credMeta.value.isNegative()) findings.push(makeFinding('NEGATIVE_PACIOLI_ENTRY', rowId, 'Pacioli debit and credit entries must be non-negative'));
      if (!debMeta.value.isZero() && !credMeta.value.isZero()) findings.push(makeFinding('SPLIT_SINGLE_ROW_DEBIT_CREDIT', rowId, 'Single journal line carries both non-zero debit and credit'));
      const debBase = debMeta.value.mul(rate), credBase = credMeta.value.mul(rate);
      sumDebitsBase = sumDebitsBase.add(debBase); sumCreditsBase = sumCreditsBase.add(credBase);
      if (hasOwn(item, 'eligibleForMilestone') && item.eligibleForMilestone !== undefined) {
        if (typeof item.eligibleForMilestone !== 'boolean') throw new TypeError(`ELIGIBLE_FLAG_NOT_BOOLEAN:${rowId}`);
        if (item.eligibleForMilestone) { hasExplicitMilestoneFlags = true; sumMilestoneDebitsBase = sumMilestoneDebitsBase.add(debBase); }
      }
      lineSummaries.push(Object.freeze({ id: rowId, currency: ccy, debitBase: formatAmountPair(debBase), creditBase: formatAmountPair(credBase) }));
    } else {
      const amtMeta = RationalQ.parseWithMeta(hasOwn(item, 'amount') && item.amount !== undefined ? item.amount : item.cost);
      if (amtMeta.currencySymbol && !SYMBOL_TO_ISO[amtMeta.currencySymbol].has(ccy)) findings.push(makeFinding('CURRENCY_SYMBOL_MISMATCH', rowId, `Symbol ${amtMeta.currencySymbol} conflicts with ${ccy}`));
      if (amtMeta.value.isNegative()) findings.push(makeFinding('NEGATIVE_WORK_ITEM_COST', rowId, 'Work-item cost cannot be negative in milestone rollup'));
      const amtBase = amtMeta.value.mul(rate);
      sumRollupBase = sumRollupBase.add(amtBase);
      lineSummaries.push(Object.freeze({ id: rowId, currency: ccy, amountBase: formatAmountPair(amtBase) }));
    }
  }

  let balanced = !hadMissingFx, totalBase, pacioliDelta = RationalQ.ZERO;
  if (mode === 'pacioli_double_entry') {
    pacioliDelta = sumDebitsBase.sub(sumCreditsBase);
    balanced = !hadMissingFx && pacioliDelta.isZero();
    if (!pacioliDelta.isZero()) findings.push(makeFinding('PACIOLI_UNBALANCED_LEDGER', cleanEpicKey, `Debits minus credits delta is ${pacioliDelta.toFractionString()} (${pacioliDelta.toDecimalString(2)} ${baseCcy})`));
    totalBase = hasExplicitMilestoneFlags ? sumMilestoneDebitsBase : sumDebitsBase;
  } else {
    totalBase = sumRollupBase; sumDebitsBase = sumRollupBase; sumCreditsBase = sumRollupBase;
  }
  if (totalBase.isNegative() || totalBase.isZero()) findings.push(makeFinding('NON_POSITIVE_EPIC_TOTAL', cleanEpicKey, `Computed epic totalBase must be strictly positive, got ${totalBase.toFractionString()}`));

  let approvedBudgetQ = null;
  if (approvedBudgetBase !== undefined && approvedBudgetBase !== null) {
    approvedBudgetQ = parseBaseAmountWithSymbolCheck(approvedBudgetBase, baseCcy, findings, cleanEpicKey, 'approvedBudgetBase');
    if (approvedBudgetQ.isNegative()) throw new RangeError('NEGATIVE_APPROVED_BUDGET');
    if (totalBase.cmp(approvedBudgetQ) > 0) findings.push(makeFinding('BUDGET_CAP_EXCEEDED', cleanEpicKey, `Total ${totalBase.toDecimalString(2)} exceeds approved budget ${approvedBudgetQ.toDecimalString(2)} by ${totalBase.sub(approvedBudgetQ).toFractionString()}`));
  }

  let claimedTotalQ = null, executiveDiscrepancyQ = RationalQ.ZERO;
  if (claimedExecutiveTotalBase !== undefined && claimedExecutiveTotalBase !== null) {
    claimedTotalQ = parseBaseAmountWithSymbolCheck(claimedExecutiveTotalBase, baseCcy, findings, cleanEpicKey, 'claimedExecutiveTotalBase');
    executiveDiscrepancyQ = totalBase.sub(claimedTotalQ).abs();
    if (!executiveDiscrepancyQ.isZero()) findings.push(makeFinding('EXECUTIVE_TOTAL_MISMATCH', cleanEpicKey, `Computed total ${totalBase.toFractionString()} != claimed ${claimedTotalQ.toFractionString()}; diff=${executiveDiscrepancyQ.toFractionString()}`));
  }

  const fxRatesUsed = {}, sortedCcys = Array.from(usedCurrencies).sort(utf16Cmp);
  for (let i = 0; i < sortedCcys.length; i += 1) if (hasOwn(fxMap, sortedCcys[i])) fxRatesUsed[sortedCcys[i]] = fxMap[sortedCcys[i]].toFractionString();

  return deepFreeze({
    epicKey: cleanEpicKey, baseCurrency: baseCcy, mode, balanced,
    debitsBase: formatAmountPair(sumDebitsBase), creditsBase: formatAmountPair(sumCreditsBase),
    pacioliDeltaBase: formatAmountPair(pacioliDelta), totalBase: formatAmountPair(totalBase),
    approvedBudgetBase: approvedBudgetQ ? formatAmountPair(approvedBudgetQ) : null,
    claimedExecutiveTotalBase: claimedTotalQ ? formatAmountPair(claimedTotalQ) : null,
    executiveDiscrepancyBase: formatAmountPair(executiveDiscrepancyQ),
    fxRatesUsed, lineCount: workItems.length, lines: lineSummaries, findings: sortFindings(findings)
  });
}

// 3. Pillar 3: Atlassian Teamwork Graph DAG & Transitive Blocker Auditor
class LexMinHeap {
  constructor() { this.data = []; }
  get size() { return this.data.length; }
  push(val) {
    const a = this.data; a.push(val);
    for (let i = a.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (utf16Cmp(a[p], a[i]) <= 0) break;
      const tmp = a[p]; a[p] = a[i]; a[i] = tmp; i = p;
    }
  }
  pop() {
    const a = this.data;
    if (a.length === 0) return undefined;
    const top = a[0], last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      for (let i = 0, n = a.length; ; ) {
        const l = (i << 1) + 1, r = l + 1;
        let s = i;
        if (l < n && utf16Cmp(a[l], a[s]) < 0) s = l;
        if (r < n && utf16Cmp(a[r], a[s]) < 0) s = r;
        if (s === i) break;
        const tmp = a[i]; a[i] = a[s]; a[s] = tmp; i = s;
      }
    }
    return top;
  }
}

function canonicalizeCycleArray(arr) {
  if (arr.length <= 1) return arr.slice();
  let minIdx = 0;
  for (let i = 1; i < arr.length; i += 1) if (utf16Cmp(arr[i], arr[minIdx]) < 0) minIdx = i;
  return arr.slice(minIdx).concat(arr.slice(0, minIdx));
}

function extractSccCyclesAndKeys(residualKeys, residualSet, depsOf) {
  const indexMap = Object.create(null), lowlink = Object.create(null), onStack = Object.create(null), tarjanStack = [], sccs = [];
  let currentIndex = 0;
  for (let i = 0; i < residualKeys.length; i += 1) {
    const root = residualKeys[i];
    if (hasOwn(indexMap, root)) continue;
    indexMap[root] = lowlink[root] = currentIndex++; onStack[root] = true; tarjanStack.push(root);
    const callStack = [{ u: root, edgeIdx: 0 }];
    while (callStack.length > 0) {
      const frame = callStack[callStack.length - 1], u = frame.u, uDeps = depsOf[u];
      if (frame.edgeIdx < uDeps.length) {
        const w = uDeps[frame.edgeIdx++];
        if (!residualSet[w]) continue;
        if (!hasOwn(indexMap, w)) {
          indexMap[w] = lowlink[w] = currentIndex++; onStack[w] = true; tarjanStack.push(w);
          callStack.push({ u: w, edgeIdx: 0 });
        } else if (onStack[w] && indexMap[w] < lowlink[u]) lowlink[u] = indexMap[w];
      } else {
        callStack.pop();
        if (callStack.length > 0) {
          const parent = callStack[callStack.length - 1].u;
          if (lowlink[u] < lowlink[parent]) lowlink[parent] = lowlink[u];
        }
        if (lowlink[u] === indexMap[u]) {
          const comp = [];
          while (true) { const x = tarjanStack.pop(); onStack[x] = false; comp.push(x); if (x === u) break; }
          if (comp.length > 1 || depsOf[u].includes(u)) { comp.sort(utf16Cmp); sccs.push(comp); }
        }
      }
    }
  }
  const cycleKeySet = new Set(), cycles = [], seenSigs = new Set();
  for (let s = 0; s < sccs.length; s += 1) {
    const comp = sccs[s], compSet = Object.create(null);
    for (let i = 0; i < comp.length; i += 1) { compSet[comp[i]] = true; cycleKeySet.add(comp[i]); }
    if (comp.length === 1) { cycles.push(Object.freeze([comp[0]])); seenSigs.add(comp[0]); continue; }
    const covered = Object.create(null);
    for (let i = 0; i < comp.length; i += 1) {
      const start = comp[i];
      if (covered[start]) continue;
      const queue = [start], parent = Object.create(null), visited = Object.create(null);
      let backSource = null;
      for (let q = 0; q < queue.length && backSource === null; q += 1) {
        const curr = queue[q], nexts = depsOf[curr];
        for (let e = 0; e < nexts.length; e += 1) {
          const nxt = nexts[e];
          if (!compSet[nxt]) continue;
          if (nxt === start) { backSource = curr; break; }
          if (!visited[nxt]) { visited[nxt] = true; parent[nxt] = curr; queue.push(nxt); }
        }
      }
      if (backSource !== null) {
        const rev = [backSource];
        for (let cur = backSource; cur !== start; ) { cur = parent[cur]; rev.push(cur); }
        rev.reverse();
        for (let c = 0; c < rev.length; c += 1) covered[rev[c]] = true;
        const canon = canonicalizeCycleArray(rev), sig = canon.join('->');
        if (!seenSigs.has(sig)) { seenSigs.add(sig); cycles.push(Object.freeze(canon)); }
      }
    }
  }
  cycles.sort((a, b) => utf16Cmp(a.join('->'), b.join('->')));
  return { cycles, cycleKeySet };
}

function auditTeamworkGraphDag(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('DAG_INPUT_MUST_BE_OBJECT');
  assertSafeContainer(input);
  const nodes = hasOwn(input, 'nodes') ? input.nodes : undefined;
  const citedKeys = hasOwn(input, 'citedKeys') && input.citedKeys !== undefined ? input.citedKeys : [];
  if (!Array.isArray(nodes) || !Array.isArray(citedKeys)) throw new TypeError('DAG_NODES_AND_CITED_KEYS_MUST_BE_ARRAYS');
  assertSafeContainer(nodes); assertSafeContainer(citedKeys);
  if (nodes.length > MAX_DAG_NODES || citedKeys.length > MAX_DAG_EDGES) throw new RangeError('DAG_LIMIT_EXCEEDED');

  const findings = [], nodeMap = Object.create(null), allKeys = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (n === null || typeof n !== 'object' || Array.isArray(n)) throw new TypeError(`DAG_NODE_NOT_OBJECT:${i}`);
    assertSafeContainer(n);
    const rawKey = hasOwn(n, 'key') ? n.key : undefined, rawStatus = hasOwn(n, 'status') ? n.status : undefined;
    assertWellFormedString(rawKey, 'NODE_KEY'); assertWellFormedString(rawStatus, 'NODE_STATUS');
    const rawKind = hasOwn(n, 'kind') ? n.kind : undefined;
    if (rawKind !== undefined) assertWellFormedString(rawKind, 'NODE_KIND');
    const rawReq = hasOwn(n, 'requiredForRelease') ? n.requiredForRelease : undefined;
    if (rawReq !== undefined && typeof rawReq !== 'boolean') throw new TypeError(`DAG_REQUIRED_FLAG_NOT_BOOLEAN:${rawKey}`);
    const rawDeps = hasOwn(n, 'dependsOn') ? n.dependsOn : undefined;
    if (rawDeps !== undefined && !Array.isArray(rawDeps)) throw new TypeError(`DAG_DEPENDS_ON_NOT_ARRAY:${rawKey}`);
    if (rawDeps) assertSafeContainer(rawDeps);
    const key = rawKey.trim();
    if (key.length === 0 || key.length > 128) throw new RangeError('INVALID_DAG_NODE_KEY');
    if (hasOwn(nodeMap, key)) { findings.push(makeFinding('DUPLICATE_GRAPH_NODE', key, `Duplicate Teamwork Graph node definition for ${key}`)); continue; }
    nodeMap[key] = {
      key, kind: rawKind ? rawKind.trim() : 'jira_issue', status: rawStatus.trim(),
      complete: DONE_SET.has(rawStatus.trim().toLowerCase()), requiredForRelease: rawReq === true,
      rawDependsOn: rawDeps ? rawDeps.slice() : []
    };
    allKeys.push(key);
  }
  allKeys.sort(utf16Cmp);

  const depsOf = Object.create(null), dependentsOf = Object.create(null), inDegree = Object.create(null), hasPhantomDep = Object.create(null), phantomKeysSet = new Set();
  let totalRawEdges = 0;
  for (let i = 0; i < allKeys.length; i += 1) {
    const k = allKeys[i]; depsOf[k] = []; dependentsOf[k] = []; inDegree[k] = 0; hasPhantomDep[k] = false;
  }
  for (let i = 0; i < allKeys.length; i += 1) {
    const k = allKeys[i], rawDeps = nodeMap[k].rawDependsOn;
    totalRawEdges += rawDeps.length;
    if (totalRawEdges > MAX_DAG_EDGES) throw new RangeError('DAG_EDGE_LIMIT_EXCEEDED');
    const seenDeps = new Set();
    for (let j = 0; j < rawDeps.length; j += 1) {
      assertWellFormedString(rawDeps[j], 'DEPENDENCY_KEY');
      const depKey = rawDeps[j].trim();
      if (depKey.length === 0) throw new RangeError(`EMPTY_DEPENDENCY_KEY_IN:${k}`);
      if (seenDeps.has(depKey)) continue;
      seenDeps.add(depKey);
      if (!hasOwn(nodeMap, depKey)) {
        hasPhantomDep[k] = true; phantomKeysSet.add(depKey);
        findings.push(makeFinding('PHANTOM_GRAPH_NODE', depKey, `Node ${k} dependsOn missing Teamwork Graph target ${depKey}`));
      } else {
        depsOf[k].push(depKey); dependentsOf[depKey].push(k); inDegree[k] += 1;
      }
    }
    depsOf[k].sort(utf16Cmp);
  }
  for (let i = 0; i < allKeys.length; i += 1) dependentsOf[allKeys[i]].sort(utf16Cmp);

  const seenCitations = new Set();
  for (let i = 0; i < citedKeys.length; i += 1) {
    assertWellFormedString(citedKeys[i], 'CITED_KEY');
    const ck = citedKeys[i].trim();
    if (ck.length === 0) throw new RangeError('EMPTY_CITED_KEY');
    if (seenCitations.has(ck)) continue;
    seenCitations.add(ck);
    if (!hasOwn(nodeMap, ck)) {
      phantomKeysSet.add(ck);
      findings.push(makeFinding('PHANTOM_GRAPH_NODE', ck, `Confluence citedKey ${ck} does not exist in Teamwork Graph`));
    }
  }

  const heap = new LexMinHeap(), topologicalOrder = [];
  for (let i = 0; i < allKeys.length; i += 1) if (inDegree[allKeys[i]] === 0) heap.push(allKeys[i]);
  while (heap.size > 0) {
    const u = heap.pop();
    topologicalOrder.push(u);
    const outs = dependentsOf[u];
    for (let i = 0; i < outs.length; i += 1) { inDegree[outs[i]] -= 1; if (inDegree[outs[i]] === 0) heap.push(outs[i]); }
  }

  let cycles = [], cycleKeySet = new Set();
  if (topologicalOrder.length < allKeys.length) {
    const residualSet = Object.create(null), residualKeys = [];
    for (let i = 0; i < allKeys.length; i += 1) if (inDegree[allKeys[i]] > 0) { residualSet[allKeys[i]] = true; residualKeys.push(allKeys[i]); }
    const extracted = extractSccCyclesAndKeys(residualKeys, residualSet, depsOf);
    cycles = extracted.cycles; cycleKeySet = extracted.cycleKeySet;
    for (let i = 0; i < cycles.length; i += 1) {
      const canon = cycles[i];
      findings.push(makeFinding('DAG_DEPENDENCY_CYCLE', canon[0], `Directed dependency cycle detected: ${canon.concat([canon[0]]).join(' -> ')}`));
    }
  }

  const blockerReasons = Object.create(null);
  for (let i = 0; i < allKeys.length; i += 1) if (inDegree[allKeys[i]] > 0) blockerReasons[allKeys[i]] = cycleKeySet.has(allKeys[i]) ? `in_cycle(${allKeys[i]})` : 'blocked_by_upstream_cycle';
  for (let i = 0; i < topologicalOrder.length; i += 1) {
    const v = topologicalOrder[i], info = nodeMap[v], reasons = [];
    if (!info.complete) reasons.push(`self_incomplete(${v}:${info.status})`);
    if (hasPhantomDep[v]) reasons.push(`phantom_dependency_on(${v})`);
    for (let j = 0; j < depsOf[v].length; j += 1) if (blockerReasons[depsOf[v][j]]) reasons.push(`upstream_tainted(${depsOf[v][j]})`);
    if (reasons.length > 0) blockerReasons[v] = reasons.join('; ');
  }

  const unresolvedBlockerKeys = [];
  for (let i = 0; i < allKeys.length; i += 1) {
    const v = allKeys[i], info = nodeMap[v];
    if (blockerReasons[v] && (info.requiredForRelease || info.complete)) {
      unresolvedBlockerKeys.push(v);
      findings.push(makeFinding('UPSTREAM_BLOCKER_UNRESOLVED', v, `Node ${v} (status=${info.status}, requiredForRelease=${info.requiredForRelease}) tainted: ${blockerReasons[v]}`));
    }
  }

  return deepFreeze({
    nodeCount: allKeys.length, isAcyclic: cycles.length === 0, topologicalOrder, cycles,
    cycleKeys: Array.from(cycleKeySet).sort(utf16Cmp), phantomKeys: Array.from(phantomKeysSet).sort(utf16Cmp),
    unresolvedBlockerKeys, findings: sortFindings(findings)
  });
}

// 4. Pillar 4: Rule 14 Zero-PII & Secret Sanctuary Scanner (Zero-Echo)
const EMAIL_RE = /(?:^|[^A-Za-z0-9._%+-])([A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24})(?=$|[^A-Za-z0-9.-]|[.-](?:$|[^A-Za-z0-9]))/;
const TOKEN_PATTERNS = Object.freeze([
  /ATATT[A-Za-z0-9_=-]{10,}/, /ATAT[A-Za-z0-9_=-]{12,}/, /sk-(?:proj-|live-|test-|ant-)?[A-Za-z0-9_-]{16,}/,
  /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /AKIA[0-9A-Z]{16}/,
  /xox[baprs]-[A-Za-z0-9-]{10,}/, /(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{16,}/i
]);
const CARD_CANDIDATE_RE = /(?:^|[^\d])(\d(?:[ -]?\d){12,18})(?=$|[^\d])/g;

function passesBigIntLuhn(digits) {
  if (digits.length < 13 || digits.length > 19 || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0n, dbl = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = BigInt(digits.charCodeAt(i) - 48);
    if (dbl) { d <<= 1n; if (d > 9n) d -= 9n; }
    sum += d; dbl = !dbl;
  }
  return sum % 10n === 0n;
}

function inspectStringForSanctuary(str, targetRef, findings) {
  assertWellFormedString(str, 'METADATA_STRING');
  if (str.length === 0) return;
  const tag = `<redacted len=${str.length}>`;
  if (EMAIL_RE.test(str)) findings.push(makeFinding('PII_EMAIL_LEAK', targetRef, `Email pattern detected in ${targetRef} (${tag})`));
  for (let i = 0; i < TOKEN_PATTERNS.length; i += 1) {
    if (TOKEN_PATTERNS[i].test(str)) { findings.push(makeFinding('SECRET_TOKEN_LEAK', targetRef, `API/Atlassian secret token pattern detected in ${targetRef} (${tag})`)); break; }
  }
  CARD_CANDIDATE_RE.lastIndex = 0;
  for (let m = CARD_CANDIDATE_RE.exec(str); m !== null; m = CARD_CANDIDATE_RE.exec(str)) {
    const raw = m[1];
    if (!(raw.includes(' ') && raw.includes('-')) && passesBigIntLuhn(raw.replace(/[ -]/g, ''))) {
      findings.push(makeFinding('PII_CARD_LEAK', targetRef, `Luhn-valid PAN sequence detected in ${targetRef} (${tag})`));
      break;
    }
  }
}

function scanReleaseMetadataSanctuary(metadataObj) {
  const findings = [], state = { visits: 0, scannedStrings: 0, totalChars: 0 }, active = new WeakSet();
  function walk(node, depth, pathTag) {
    if (depth > MAX_JCS_DEPTH) throw new RangeError('SANCTUARY_MAX_DEPTH_EXCEEDED');
    if (++state.visits > MAX_JCS_VISITS) throw new RangeError('SANCTUARY_MAX_VISITS_EXCEEDED');
    if (node === null || node === undefined) return;
    const t = typeof node;
    if (t === 'boolean' || t === 'bigint') return;
    if (t === 'number') { if (!Number.isFinite(node)) throw new TypeError('SANCTUARY_NON_FINITE_NUMBER'); return; }
    if (t === 'function' || t === 'symbol') throw new TypeError('SANCTUARY_UNSAFE_VALUE_TYPE');
    if (t === 'string') {
      state.totalChars += node.length;
      if (state.totalChars > MAX_SANCTUARY_CHARS) throw new RangeError('SANCTUARY_CHAR_BUDGET_EXCEEDED');
      state.scannedStrings += 1;
      inspectStringForSanctuary(node, pathTag, findings);
      return;
    }
    if (RQ_INSTANCES.has(node)) return;
    assertSafeContainer(node);
    if (active.has(node)) throw new TypeError('SANCTUARY_OBJECT_CYCLE_DETECTED');
    active.add(node);
    if (Array.isArray(node)) {
      if (node.length > MAX_JCS_VISITS) throw new RangeError('SANCTUARY_ARRAY_TOO_LARGE');
      for (let i = 0; i < node.length; i += 1) walk(node[i], depth + 1, `${pathTag}[${i}]`);
    } else {
      const keys = Object.keys(node).sort(utf16Cmp);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i], keyTag = `key#${shortKeyHash(`${pathTag}.${k}`)}`;
        state.totalChars += k.length;
        if (state.totalChars > MAX_SANCTUARY_CHARS) throw new RangeError('SANCTUARY_CHAR_BUDGET_EXCEEDED');
        state.scannedStrings += 1;
        inspectStringForSanctuary(k, keyTag, findings);
        walk(node[k], depth + 1, keyTag);
      }
    }
    active.delete(node);
  }
  walk(metadataObj, 0, 'root');
  const sorted = sortFindings(findings);
  return deepFreeze({
    clean: sorted.length === 0, scannedStrings: state.scannedStrings, leakCount: sorted.length,
    findingCodes: Array.from(new Set(sorted.map((f) => f.code))).sort(utf16Cmp), findings: sorted
  });
}

// 5. Pillar 5: RFC 8785 JCS Serializer & RFC 6962 (§2.1) Binary Merkle Tree
function canonicalizeJcs(value) {
  const active = new WeakSet();
  let visits = 0;
  function ser(v, depth) {
    if (depth > MAX_JCS_DEPTH) throw new RangeError('JCS_MAX_DEPTH_EXCEEDED');
    if (++visits > MAX_JCS_VISITS) throw new RangeError('JCS_MAX_VISITS_EXCEEDED');
    if (v === null) return 'null';
    const t = typeof v;
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'number') {
      if (!Number.isFinite(v) || Object.is(v, -0) || !Number.isSafeInteger(v)) throw new TypeError('JCS_NON_SAFE_INTEGER_OR_NEG_ZERO_REJECTED');
      return String(v);
    }
    if (t === 'string') { assertWellFormedString(v, 'JCS_STRING'); return JSON.stringify(v); }
    if (t === 'bigint' || t === 'undefined' || t === 'function' || t === 'symbol') throw new TypeError(`JCS_UNSUPPORTED_PRIMITIVE:${t}`);
    if (RQ_INSTANCES.has(v)) throw new TypeError('JCS_RAW_RATIONALQ_INSTANCE_FORBIDDEN');
    assertSafeContainer(v);
    if (active.has(v)) throw new TypeError('JCS_CYCLE_DETECTED');
    active.add(v);
    let out;
    if (Array.isArray(v)) {
      const parts = [];
      for (let i = 0; i < v.length; i += 1) {
        const elem = hasOwn(v, i) ? v[i] : undefined;
        if (elem === undefined) throw new TypeError('JCS_SPARSE_OR_UNDEFINED_ARRAY_ELEMENT');
        parts.push(ser(elem, depth + 1));
      }
      out = `[${parts.join(',')}]`;
    } else {
      const keys = Object.keys(v).sort(utf16Cmp), parts = [];
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        assertWellFormedString(k, 'JCS_KEY');
        const val = v[k];
        if (val === undefined) { if (++visits > MAX_JCS_VISITS) throw new RangeError('JCS_MAX_VISITS_EXCEEDED'); continue; }
        parts.push(`${JSON.stringify(k)}:${ser(val, depth + 1)}`);
      }
      out = `{${parts.join(',')}}`;
    }
    active.delete(v);
    return out;
  }
  return ser(value, 0);
}

const MERKLE_INTERNAL_BUF = Buffer.alloc(65);
MERKLE_INTERNAL_BUF[0] = 0x01;
const LEAF_PREFIX_BUF = Buffer.from([0x00]);

function hashMerkleLeafBuf(utf8Str) {
  assertWellFormedString(utf8Str, 'MERKLE_LEAF');
  return crypto.createHash('sha256').update(LEAF_PREFIX_BUF).update(utf8Str, 'utf8').digest();
}

function hashMerkleNodeBuf(left32, right32) {
  left32.copy(MERKLE_INTERNAL_BUF, 1, 0, 32);
  right32.copy(MERKLE_INTERNAL_BUF, 33, 0, 32);
  return crypto.createHash('sha256').update(MERKLE_INTERNAL_BUF).digest();
}

const maxPow2LessThan = (m) => { let k = 1; while ((k << 1) < m) k <<= 1; return k; };

function validateLeavesArray(leavesUtf8) {
  if (!Array.isArray(leavesUtf8)) throw new TypeError('MERKLE_LEAVES_MUST_BE_ARRAY');
  assertSafeContainer(leavesUtf8);
  if (leavesUtf8.length < 1 || leavesUtf8.length > 64) throw new RangeError('MERKLE_LEAF_COUNT_OUT_OF_RANGE_1_64');
  return leavesUtf8.map(hashMerkleLeafBuf);
}

function computeSubtreeHash(leafHashes, lo, hi) {
  const m = hi - lo;
  if (m === 1) return leafHashes[lo];
  const k = maxPow2LessThan(m);
  return hashMerkleNodeBuf(computeSubtreeHash(leafHashes, lo, lo + k), computeSubtreeHash(leafHashes, lo + k, hi));
}

function buildRfc6962MerkleTree(leavesUtf8) {
  const leafHashes = validateLeavesArray(leavesUtf8);
  return deepFreeze({
    leafCount: leafHashes.length,
    leafHashesHex: leafHashes.map((b) => b.toString('hex')),
    rootHex: computeSubtreeHash(leafHashes, 0, leafHashes.length).toString('hex')
  });
}

function generateInclusionProof(leavesUtf8, index) {
  const leafHashes = validateLeavesArray(leavesUtf8);
  if (typeof index !== 'number' || Object.is(index, -0) || !Number.isSafeInteger(index) || index < 0 || index >= leafHashes.length) {
    throw new RangeError('MERKLE_PROOF_INDEX_OUT_OF_BOUNDS');
  }
  const proofHex = [];
  (function walk(lo, hi, idx) {
    const m = hi - lo;
    if (m === 1) return;
    const k = maxPow2LessThan(m);
    if (idx < lo + k) { walk(lo, lo + k, idx); proofHex.push(computeSubtreeHash(leafHashes, lo + k, hi).toString('hex')); }
    else { walk(lo + k, hi, idx); proofHex.push(computeSubtreeHash(leafHashes, lo, lo + k).toString('hex')); }
  })(0, leafHashes.length, index);
  return Object.freeze(proofHex);
}

function verifyInclusionProof(leafUtf8, index, totalLeaves, proof, rootHex) {
  try {
    if (typeof leafUtf8 !== 'string' || (typeof leafUtf8.isWellFormed === 'function' && !leafUtf8.isWellFormed())) return false;
    if (
      typeof index !== 'number' || Object.is(index, -0) || !Number.isSafeInteger(index) ||
      typeof totalLeaves !== 'number' || Object.is(totalLeaves, -0) || !Number.isSafeInteger(totalLeaves) ||
      totalLeaves < 1 || totalLeaves > 64 || index < 0 || index >= totalLeaves || !Array.isArray(proof)
    ) return false;
    assertSafeContainer(proof);
    const expectedRootBuf = decodeHexFixed(rootHex, 32);
    if (!expectedRootBuf) return false;
    const siblingBufs = new Array(proof.length);
    for (let i = 0; i < proof.length; i += 1) {
      const b = decodeHexFixed(proof[i], 32);
      if (!b) return false;
      siblingBufs[i] = b;
    }
    const leafBuf = hashMerkleLeafBuf(leafUtf8);
    let pos = 0;
    function reconstruct(lo, hi, idx) {
      const m = hi - lo;
      if (m === 1) return leafBuf;
      const k = maxPow2LessThan(m);
      if (idx < lo + k) {
        const leftH = reconstruct(lo, lo + k, idx);
        return !leftH || pos >= siblingBufs.length ? null : hashMerkleNodeBuf(leftH, siblingBufs[pos++]);
      }
      const rightH = reconstruct(lo + k, hi, idx);
      return !rightH || pos >= siblingBufs.length ? null : hashMerkleNodeBuf(siblingBufs[pos++], rightH);
    }
    const computedRoot = reconstruct(0, totalLeaves, index);
    return Boolean(computedRoot && pos === siblingBufs.length && safeDigestEqual32(computedRoot, expectedRootBuf));
  } catch (_e) { return false; }
}

// 6. Pillar 6: Milestone Escrow Gate & Ed25519 7-Leaf Certificate Verifier
function parseAndValidateTranches(tranchesInput) {
  const rawList = tranchesInput === undefined ? DEFAULT_TRANCHES : tranchesInput;
  if (!Array.isArray(rawList) || rawList.length === 0 || rawList.length > 32) throw new RangeError('INVALID_TRANCHE_LIST');
  assertSafeContainer(rawList);
  const parsed = [], seenNames = new Set();
  let weightSum = RationalQ.ZERO;
  for (let i = 0; i < rawList.length; i += 1) {
    const t = rawList[i];
    if (t === null || typeof t !== 'object' || Array.isArray(t)) throw new TypeError(`TRANCHE_NOT_OBJECT:${i}`);
    assertSafeContainer(t);
    const rawName = hasOwn(t, 'name') ? t.name : undefined;
    assertWellFormedString(rawName, 'TRANCHE_NAME');
    const name = rawName.trim();
    if (name.length === 0 || name.length > 128 || seenNames.has(name)) throw new RangeError(`INVALID_OR_DUPLICATE_TRANCHE_NAME:${name}`);
    seenNames.add(name);
    const shareQ = RationalQ.parse(hasOwn(t, 'share') ? t.share : undefined);
    if (shareQ.isZero() || shareQ.isNegative()) throw new RangeError(`INVALID_TRANCHE_WEIGHT_NON_POSITIVE:${name}`);
    weightSum = weightSum.add(shareQ);
    parsed.push({ name, shareQ });
  }
  if (!weightSum.equals(RationalQ.ONE)) throw new RangeError(`INVALID_TRANCHE_WEIGHTS_SUM:${weightSum.toFractionString()}`);
  return parsed;
}

function parseEd25519Key(rawKey, isPrivate) {
  let obj;
  if (rawKey instanceof crypto.KeyObject) {
    if (rawKey.type !== (isPrivate ? 'private' : 'public')) throw new TypeError('KEYPAIR_MUST_BE_ED25519');
    obj = rawKey;
  } else if (typeof rawKey === 'string') {
    obj = isPrivate ? crypto.createPrivateKey({ key: rawKey, format: 'pem' }) : crypto.createPublicKey({ key: rawKey, format: 'pem', type: 'spki' });
  } else if (Buffer.isBuffer(rawKey)) {
    obj = isPrivate ? crypto.createPrivateKey({ key: rawKey, format: 'der', type: 'pkcs8' }) : crypto.createPublicKey({ key: rawKey, format: 'der', type: 'spki' });
  } else throw new TypeError('INVALID_ED25519_KEY_FORMAT');
  if (obj.asymmetricKeyType !== 'ed25519') throw new TypeError('KEYPAIR_MUST_BE_ED25519');
  return obj;
}

function resolveEd25519SigningKeys(keyPairOptional) {
  if (keyPairOptional === undefined || keyPairOptional === null) {
    const pair = crypto.generateKeyPairSync('ed25519');
    return { privateKeyObj: pair.privateKey, publicKeyPem: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString() };
  }
  if (typeof keyPairOptional !== 'object' || Array.isArray(keyPairOptional)) throw new TypeError('KEYPAIR_MUST_BE_OBJECT');
  const priv = hasOwn(keyPairOptional, 'privateKey') ? keyPairOptional.privateKey : undefined;
  const pub = hasOwn(keyPairOptional, 'publicKey') ? keyPairOptional.publicKey : undefined;
  if (!priv || !pub) throw new TypeError('KEYPAIR_MISSING_KEYS');
  const privObj = parseEd25519Key(priv, true), pubObj = parseEd25519Key(pub, false);
  const derivedPem = crypto.createPublicKey(privObj).export({ type: 'spki', format: 'pem' }).toString();
  const givenPem = pubObj.export({ type: 'spki', format: 'pem' }).toString();
  if (derivedPem !== givenPem) throw new RangeError('KEYPAIR_PUBLIC_PRIVATE_MISMATCH');
  return { privateKeyObj: privObj, publicKeyPem: givenPem };
}

function evaluateMilestoneEscrowGate(input, keyPairOptional) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('GATE_INPUT_MUST_BE_OBJECT');
  assertSafeContainer(input);
  const ledger = hasOwn(input, 'ledger') ? input.ledger : undefined;
  const dag = hasOwn(input, 'dag') ? input.dag : undefined;
  const metadata = hasOwn(input, 'metadata') && input.metadata !== undefined ? input.metadata : {};
  const governance = hasOwn(input, 'governance') ? input.governance : undefined;
  const tranchesCfg = hasOwn(input, 'tranches') ? input.tranches : undefined;

  if (governance === null || typeof governance !== 'object' || Array.isArray(governance)) throw new TypeError('GOVERNANCE_MUST_BE_OBJECT');
  assertSafeContainer(governance);
  const ciOk = hasOwn(governance, 'ciChecksPassed') ? governance.ciChecksPassed : undefined;
  const secOk = hasOwn(governance, 'securityReviewApproved') ? governance.securityReviewApproved : undefined;
  if (typeof ciOk !== 'boolean' || typeof secOk !== 'boolean') throw new TypeError('GOVERNANCE_FLAGS_MUST_BE_BOOLEAN');

  const parsedTranches = parseAndValidateTranches(tranchesCfg);
  const { privateKeyObj, publicKeyPem } = resolveEd25519SigningKeys(keyPairOptional);
  const ledgerReport = reconcileMultiCurrencyEpic(ledger);
  const dagReport = auditTeamworkGraphDag(dag);

  const sancMeta = scanReleaseMetadataSanctuary({ releaseMetadata: metadata, epicKey: ledgerReport.epicKey });
  const sancLedger = scanReleaseMetadataSanctuary({ workItems: ledger.workItems });
  const sancDag = scanReleaseMetadataSanctuary({ dagNodes: dag.nodes, citedKeys: hasOwn(dag, 'citedKeys') && dag.citedKeys !== undefined ? dag.citedKeys : [] });
  const mergedSancFindings = sortFindings(sancMeta.findings.concat(sancLedger.findings, sancDag.findings));
  const sanctuaryReport = deepFreeze({
    clean: mergedSancFindings.length === 0,
    scannedStrings: sancMeta.scannedStrings + sancLedger.scannedStrings + sancDag.scannedStrings,
    leakCount: mergedSancFindings.length,
    findingCodes: Array.from(new Set(mergedSancFindings.map((f) => f.code))).sort(utf16Cmp),
    findings: mergedSancFindings
  });

  const govFindings = [];
  if (!ciOk) govFindings.push(makeFinding('GOVERNANCE_CI_CHECKS_FAILED', 'ciChecksPassed', 'CI checks did not pass'));
  if (!secOk) govFindings.push(makeFinding('GOVERNANCE_SECURITY_REVIEW_UNAPPROVED', 'securityReviewApproved', 'Security review is not approved'));

  const allFindings = sortFindings(ledgerReport.findings.concat(dagReport.findings, sanctuaryReport.findings, govFindings));
  const allClean = allFindings.length === 0 && ledgerReport.balanced === true && dagReport.isAcyclic === true && sanctuaryReport.clean === true && ciOk === true && secOk === true;
  const verdict = allClean ? 'VERIFIED_RELEASE_ESCROW' : 'FAIL_HOLD_ESCROW';
  const totalBaseQ = RationalQ.parse(ledgerReport.totalBase.rat), trancheAllocations = [];
  let sumUnlockedQ = RationalQ.ZERO;

  for (let i = 0; i < parsedTranches.length; i += 1) {
    const t = parsedTranches[i], unlockedQ = allClean ? totalBaseQ.mul(t.shareQ) : RationalQ.ZERO;
    sumUnlockedQ = sumUnlockedQ.add(unlockedQ);
    trancheAllocations.push({ name: t.name, shareRat: t.shareQ.toFractionString(), amountRat: unlockedQ.toFractionString(), amountDec: unlockedQ.toDecimalString(2) });
  }
  if (allClean && !sumUnlockedQ.equals(totalBaseQ)) throw new Error('INTERNAL_TRANCHE_SUM_INVARIANT_VIOLATION');
  if (!allClean && !sumUnlockedQ.isZero()) throw new Error('INTERNAL_COST_ZERO_STOP_VIOLATION');

  const leafObjects = [
    { leaf: 'spec_seal', schemaVersion: SCHEMA_VERSION, costZeroStop: true },
    {
      leaf: 'multicurrency_ledger', epicKey: ledgerReport.epicKey, baseCurrency: ledgerReport.baseCurrency,
      mode: ledgerReport.mode, balanced: ledgerReport.balanced, totalBase: ledgerReport.totalBase,
      approvedBudgetBase: ledgerReport.approvedBudgetBase, claimedExecutiveTotalBase: ledgerReport.claimedExecutiveTotalBase,
      fxRatesUsed: ledgerReport.fxRatesUsed, findingCount: ledgerReport.findings.length
    },
    {
      leaf: 'teamwork_graph_dag', nodeCount: dagReport.nodeCount, isAcyclic: dagReport.isAcyclic,
      topologicalOrder: dagReport.topologicalOrder, cycleCount: dagReport.cycles.length,
      phantomCount: dagReport.phantomKeys.length, unresolvedBlockerCount: dagReport.unresolvedBlockerKeys.length,
      findingCount: dagReport.findings.length
    },
    { leaf: 'sanctuary_secret_scan', clean: sanctuaryReport.clean, scannedStrings: sanctuaryReport.scannedStrings, leakCount: sanctuaryReport.leakCount, findingCodes: sanctuaryReport.findingCodes },
    { leaf: 'governance_gates', ciChecksPassed: ciOk, securityReviewApproved: secOk, findingCount: govFindings.length },
    { leaf: 'escrow_tranches', baseCurrency: ledgerReport.baseCurrency, tranches: trancheAllocations },
    { leaf: 'verdict_summary', schemaVersion: SCHEMA_VERSION, epicKey: ledgerReport.epicKey, baseCurrency: ledgerReport.baseCurrency, verdict, allClean, totalFindings: allFindings.length, totalReleasedBase: formatAmountPair(sumUnlockedQ) }
  ];

  const leavesJcs = leafObjects.map((obj) => canonicalizeJcs(obj));
  const merkleTree = buildRfc6962MerkleTree(leavesJcs);
  const proofs = leavesJcs.map((_, idx) => generateInclusionProof(leavesJcs, idx));
  const verdictSummarySha256 = sha256HexUtf8(leavesJcs[6]);
  const signedHeaderObj = { schemaVersion: SCHEMA_VERSION, merkleRootHex: merkleTree.rootHex, totalLeaves: 7, verdict, verdictSummarySha256 };
  const sigBuf = crypto.sign(null, Buffer.from(SIG_DOMAIN + canonicalizeJcs(signedHeaderObj), 'utf8'), privateKeyObj);

  return deepFreeze({
    schemaVersion: SCHEMA_VERSION, verdict, allClean, baseCurrency: ledgerReport.baseCurrency,
    totalEpicBase: ledgerReport.totalBase, totalReleasedBase: formatAmountPair(sumUnlockedQ),
    tranches: trancheAllocations, findings: allFindings,
    pillars: { ledger: ledgerReport, dag: dagReport, sanctuary: sanctuaryReport, governance: { ciChecksPassed: ciOk, securityReviewApproved: secOk, findings: govFindings } },
    certificate: {
      schemaVersion: SCHEMA_VERSION, leafNames: LEAF_NAMES, leavesObjects: leafObjects, leavesJcs, proofs,
      merkleRootHex: merkleTree.rootHex, verdictSummarySha256, signedHeader: signedHeaderObj,
      publicKeyPem, signatureHex: sigBuf.toString('hex')
    }
  });
}

function verifyMilestoneCertificate(bundle, options) {
  try {
    if (bundle === null || typeof bundle !== 'object' || Array.isArray(bundle)) return false;
    assertSafeContainer(bundle);
    if (hasOwn(bundle, 'privateKey')) return false;
    const isWrapped = hasOwn(bundle, 'certificate') && bundle.certificate !== undefined;
    const cert = isWrapped ? bundle.certificate : bundle;
    if (cert === null || typeof cert !== 'object' || Array.isArray(cert)) return false;
    assertSafeContainer(cert);
    if (hasOwn(cert, 'privateKey') || cert.schemaVersion !== SCHEMA_VERSION) return false;
    if (
      !Array.isArray(cert.leafNames) || cert.leafNames.length !== 7 ||
      !Array.isArray(cert.leavesObjects) || cert.leavesObjects.length !== 7 ||
      !Array.isArray(cert.leavesJcs) || cert.leavesJcs.length !== 7 ||
      !Array.isArray(cert.proofs) || cert.proofs.length !== 7
    ) return false;
    assertSafeContainer(cert.leafNames); assertSafeContainer(cert.leavesObjects);
    assertSafeContainer(cert.leavesJcs); assertSafeContainer(cert.proofs);

    const rootBuf = decodeHexFixed(cert.merkleRootHex, 32), claimedVerdictShaBuf = decodeHexFixed(cert.verdictSummarySha256, 32), sigBuf = decodeHexFixed(cert.signatureHex, 64);
    if (!rootBuf || !claimedVerdictShaBuf || !sigBuf) return false;

    for (let i = 0; i < 7; i += 1) {
      const leafObj = cert.leavesObjects[i];
      if (cert.leafNames[i] !== LEAF_NAMES[i] || !leafObj || typeof leafObj !== 'object' || Array.isArray(leafObj) || leafObj.leaf !== LEAF_NAMES[i]) return false;
      const recomputedJcs = canonicalizeJcs(leafObj);
      if (recomputedJcs !== cert.leavesJcs[i] || !verifyInclusionProof(recomputedJcs, i, 7, cert.proofs[i], cert.merkleRootHex)) return false;
    }

    const rebuiltRootBuf = decodeHexFixed(buildRfc6962MerkleTree(cert.leavesJcs).rootHex, 32);
    if (!rebuiltRootBuf || !safeDigestEqual32(rebuiltRootBuf, rootBuf) || !safeDigestEqual32(Buffer.from(sha256HexUtf8(cert.leavesJcs[6]), 'hex'), claimedVerdictShaBuf)) return false;

    const [specLeaf, ledgerLeaf, dagLeaf, sancLeaf, govLeaf, trancheLeaf, verdictLeaf] = cert.leavesObjects;
    if (
      specLeaf.schemaVersion !== SCHEMA_VERSION || specLeaf.costZeroStop !== true ||
      verdictLeaf.schemaVersion !== SCHEMA_VERSION || verdictLeaf.epicKey !== ledgerLeaf.epicKey ||
      verdictLeaf.baseCurrency !== ledgerLeaf.baseCurrency || trancheLeaf.baseCurrency !== ledgerLeaf.baseCurrency
    ) return false;

    const expectedTotalFindings = ledgerLeaf.findingCount + dagLeaf.findingCount + sancLeaf.leakCount + govLeaf.findingCount;
    if (verdictLeaf.totalFindings !== expectedTotalFindings) return false;
    const epicTotalQ = RationalQ.parse(ledgerLeaf.totalBase.rat);
    if (epicTotalQ.toDecimalString(2) !== ledgerLeaf.totalBase.dec) return false;

    const expectedClean =
      expectedTotalFindings === 0 && !epicTotalQ.isZero() && !epicTotalQ.isNegative() &&
      ledgerLeaf.balanced === true && dagLeaf.isAcyclic === true &&
      dagLeaf.cycleCount === 0 && dagLeaf.phantomCount === 0 && dagLeaf.unresolvedBlockerCount === 0 &&
      sancLeaf.clean === true && govLeaf.ciChecksPassed === true && govLeaf.securityReviewApproved === true;

    if (verdictLeaf.allClean !== expectedClean || verdictLeaf.verdict !== (expectedClean ? 'VERIFIED_RELEASE_ESCROW' : 'FAIL_HOLD_ESCROW')) return false;
    if (!Array.isArray(trancheLeaf.tranches) || trancheLeaf.tranches.length === 0 || trancheLeaf.tranches.length > 32) return false;

    let shareSum = RationalQ.ZERO, allocSum = RationalQ.ZERO;
    const seenNames = new Set();
    for (let i = 0; i < trancheLeaf.tranches.length; i += 1) {
      const tr = trancheLeaf.tranches[i];
      if (!tr || typeof tr.name !== 'string' || tr.name.trim().length === 0 || seenNames.has(tr.name)) return false;
      seenNames.add(tr.name);
      const shQ = RationalQ.parse(tr.shareRat), amQ = RationalQ.parse(tr.amountRat);
      if (shQ.isZero() || shQ.isNegative() || amQ.isNegative() || amQ.toDecimalString(2) !== tr.amountDec) return false;
      if (expectedClean ? !amQ.equals(epicTotalQ.mul(shQ)) : !amQ.isZero()) return false;
      shareSum = shareSum.add(shQ); allocSum = allocSum.add(amQ);
    }
    if (!shareSum.equals(RationalQ.ONE)) return false;
    const releasedQ = RationalQ.parse(verdictLeaf.totalReleasedBase.rat);
    if (!releasedQ.equals(allocSum) || releasedQ.toDecimalString(2) !== verdictLeaf.totalReleasedBase.dec) return false;

    if (isWrapped && (
      bundle.schemaVersion !== SCHEMA_VERSION || bundle.verdict !== verdictLeaf.verdict ||
      bundle.allClean !== verdictLeaf.allClean || bundle.baseCurrency !== ledgerLeaf.baseCurrency ||
      !Array.isArray(bundle.findings) || bundle.findings.length !== verdictLeaf.totalFindings ||
      canonicalizeJcs(bundle.totalEpicBase) !== canonicalizeJcs(ledgerLeaf.totalBase) ||
      canonicalizeJcs(bundle.totalReleasedBase) !== canonicalizeJcs(verdictLeaf.totalReleasedBase) ||
      canonicalizeJcs(bundle.tranches) !== canonicalizeJcs(trancheLeaf.tranches)
    )) return false;

    if (!cert.signedHeader || typeof cert.signedHeader !== 'object' || Array.isArray(cert.signedHeader)) return false;
    assertSafeContainer(cert.signedHeader);
    if (
      cert.signedHeader.schemaVersion !== SCHEMA_VERSION || cert.signedHeader.merkleRootHex !== cert.merkleRootHex ||
      cert.signedHeader.totalLeaves !== 7 || cert.signedHeader.verdict !== verdictLeaf.verdict ||
      cert.signedHeader.verdictSummarySha256 !== cert.verdictSummarySha256
    ) return false;

    if (options !== undefined && options !== null) {
      if (typeof options !== 'object' || Array.isArray(options)) return false;
      assertSafeContainer(options);
    }
    const keySource = options && hasOwn(options, 'trustedPublicKeyPem') && options.trustedPublicKeyPem !== undefined ? options.trustedPublicKeyPem : cert.publicKeyPem;
    return crypto.verify(null, Buffer.from(SIG_DOMAIN + canonicalizeJcs(cert.signedHeader), 'utf8'), parseEd25519Key(keySource, false), sigBuf);
  } catch (_e) { return false; }
}

// 7. Pillar 7: Deterministic Self-Tests & 8 Adversarial Mutants (< 150 ms)
function buildBaselineSpecimen() {
  return {
    ledger: {
      epicKey: 'VERITAS-EPIC-108', baseCurrency: 'USD',
      fxRatesToBase: { USD: '1', EUR: '11/10', GBP: '5/4', JPY: '1/150' },
      approvedBudgetBase: '$3,000.00', claimedExecutiveTotalBase: '$2,930.75',
      workItems: [
        { id: 'JIRA-101-DR', currency: 'USD', debit: '$1,250.75', credit: '0', eligibleForMilestone: true },
        { id: 'JIRA-101-CR', currency: 'USD', debit: '0', credit: '$1,250.75', eligibleForMilestone: false },
        { id: 'JIRA-102-DR', currency: 'EUR', debit: '€800.00', credit: '0', eligibleForMilestone: true },
        { id: 'JIRA-102-CR', currency: 'EUR', debit: '0', credit: '€800.00', eligibleForMilestone: false },
        { id: 'JIRA-103-DR', currency: 'GBP', debit: '£400', credit: '0', eligibleForMilestone: true },
        { id: 'JIRA-103-CR', currency: 'GBP', debit: '0', credit: '£400', eligibleForMilestone: false },
        { id: 'JIRA-104-DR', currency: 'JPY', debit: '¥45,000', credit: '0', eligibleForMilestone: true },
        { id: 'JIRA-104-CR', currency: 'JPY', debit: '0', credit: '¥45,000', eligibleForMilestone: false }
      ]
    },
    dag: {
      nodes: [
        { key: 'CONF-SPEC-01', kind: 'confluence_page', status: 'Approved', requiredForRelease: true, dependsOn: [] },
        { key: 'JIRA-101', kind: 'jira_issue', status: 'Done', requiredForRelease: true, dependsOn: ['CONF-SPEC-01'] },
        { key: 'JIRA-102', kind: 'jira_issue', status: 'Resolved', requiredForRelease: true, dependsOn: ['CONF-SPEC-01'] },
        { key: 'JIRA-103', kind: 'jira_issue', status: 'Closed', requiredForRelease: true, dependsOn: ['JIRA-101', 'JIRA-102'] },
        { key: 'JIRA-104', kind: 'jira_issue', status: 'Completed', requiredForRelease: true, dependsOn: ['JIRA-102'] },
        { key: 'CONF-REL-06', kind: 'confluence_page', status: 'Verified', requiredForRelease: true, dependsOn: ['JIRA-103', 'JIRA-104'] }
      ],
      citedKeys: ['CONF-SPEC-01', 'JIRA-101', 'JIRA-103', 'CONF-REL-06']
    },
    metadata: { releaseTag: 'forge-rovo-v1.0.0', memo: 'Zero-PII milestone escrow release note for VERITAS-EPIC-108', ticketCount: 6 },
    governance: { ciChecksPassed: true, securityReviewApproved: true }
  };
}

const clonePlain = (v) => JSON.parse(JSON.stringify(v));
const flipLastHexNibble = (h) => h.slice(0, -1) + (h[h.length - 1] === '0' ? '1' : '0');

function runSelfTests() {
  const t0 = process.hrtime.bigint(), keyPair = crypto.generateKeyPairSync('ed25519');
  const trustedPubPem = keyPair.publicKey.export({ type: 'spki', format: 'pem' }).toString(), checks = [];
  let mutantsKilled = 0, floatRejected = false;
  const record = (name, ok, isMutant) => { const p = Boolean(ok); if (isMutant && p) mutantsKilled += 1; checks.push(Object.freeze({ name, passed: p })); };

  const baseInput = buildBaselineSpecimen(), baseBundle = evaluateMilestoneEscrowGate(baseInput, keyPair);
  try { RationalQ.parse(Number('1') / Number('2')); } catch (_e) { floatRejected = true; }
  record('baseline_4ccy_6node_verified', (
    floatRejected &&
    RationalQ.parse('($1,250.75)').toFractionString() === '-5003/4' &&
    RationalQ.parse('18.5%').toFractionString() === '37/200' &&
    RationalQ.parse('5/2').toDecimalString(0) === '2' &&
    RationalQ.parse('7/2').toDecimalString(0) === '4' &&
    RationalQ.parse('-1/1000').toDecimalString(2) === '0.00' &&
    baseBundle.verdict === 'VERIFIED_RELEASE_ESCROW' && baseBundle.allClean === true &&
    baseBundle.totalEpicBase.rat === '11723/4' && baseBundle.totalEpicBase.dec === '2930.75' &&
    baseBundle.totalReleasedBase.rat === '11723/4' &&
    baseBundle.tranches[0].amountRat === '11723/8' &&
    baseBundle.tranches[1].amountRat === '11723/16' &&
    baseBundle.tranches[2].amountRat === '11723/16' &&
    verifyMilestoneCertificate(baseBundle, { trustedPublicKeyPem: trustedPubPem }) === true
  ), false);

  const m01In = clonePlain(baseInput); m01In.ledger.claimedExecutiveTotalBase = '$2,930.76';
  const m01Res = evaluateMilestoneEscrowGate(m01In, keyPair);
  record('M01_one_cent_ledger_drift', (
    m01Res.verdict === 'FAIL_HOLD_ESCROW' && m01Res.totalReleasedBase.rat === '0/1' &&
    m01Res.tranches.every((t) => t.amountRat === '0/1' && t.amountDec === '0.00') &&
    m01Res.findings.some((f) => f.code === 'EXECUTIVE_TOTAL_MISMATCH')
  ), true);

  const m02In = clonePlain(baseInput);
  m02In.dag.nodes[1].dependsOn = ['CONF-SPEC-01', 'JIRA-104']; m02In.dag.nodes[4].dependsOn = ['JIRA-103'];
  const m02Res = evaluateMilestoneEscrowGate(m02In, keyPair);
  record('M02_three_node_dag_cycle', (
    m02Res.verdict === 'FAIL_HOLD_ESCROW' && m02Res.pillars.dag.isAcyclic === false &&
    m02Res.pillars.dag.cycleKeys.length === 3 && m02Res.totalReleasedBase.rat === '0/1' &&
    m02Res.findings.some((f) => f.code === 'DAG_DEPENDENCY_CYCLE')
  ), true);

  const m03In = clonePlain(baseInput); m03In.dag.citedKeys.push('JIRA-999-GHOST');
  const m03Res = evaluateMilestoneEscrowGate(m03In, keyPair);
  record('M03_phantom_jira_citation', (
    m03Res.verdict === 'FAIL_HOLD_ESCROW' && m03Res.totalReleasedBase.rat === '0/1' &&
    m03Res.findings.some((f) => f.code === 'PHANTOM_GRAPH_NODE' && f.target === 'JIRA-999-GHOST')
  ), true);

  const m04In = clonePlain(baseInput); m04In.dag.nodes[0].status = 'In Progress';
  const m04Res = evaluateMilestoneEscrowGate(m04In, keyPair);
  record('M04_transitive_upstream_blocker', (
    m04Res.verdict === 'FAIL_HOLD_ESCROW' && m04Res.pillars.dag.unresolvedBlockerKeys.includes('CONF-REL-06') &&
    m04Res.totalReleasedBase.rat === '0/1' &&
    m04Res.findings.some((f) => f.code === 'UPSTREAM_BLOCKER_UNRESOLVED' && f.target === 'CONF-REL-06')
  ), true);

  const m05In = clonePlain(baseInput);
  const rawToken = ['ATATT', '3xFfGF0', 'syntheticMutantTest998877'].join(''), rawEmail = ['architect.leak', 'example.org'].join('@');
  m05In.metadata.memo = `Deploy token ${rawToken} approved by ${rawEmail}.`;
  const m05Res = evaluateMilestoneEscrowGate(m05In, keyPair), m05Ser = canonicalizeJcs(m05Res);
  record('M05_sanctuary_secret_and_pii_leak', (
    m05Res.verdict === 'FAIL_HOLD_ESCROW' && m05Res.totalReleasedBase.rat === '0/1' &&
    m05Res.findings.some((f) => f.code === 'SECRET_TOKEN_LEAK') &&
    m05Res.findings.some((f) => f.code === 'PII_EMAIL_LEAK') &&
    !m05Ser.includes(rawToken) && !m05Ser.includes(rawEmail)
  ), true);

  const leaves7 = baseBundle.certificate.leavesJcs, root7 = baseBundle.certificate.merkleRootHex, proofIdx6 = baseBundle.certificate.proofs[6].slice();
  const tamperedProof6 = proofIdx6.slice(0, -1).concat([flipLastHexNibble(proofIdx6[proofIdx6.length - 1])]);
  const fakeLeaf = Buffer.concat([Buffer.from([0x01]), Buffer.from(leaves7[0], 'utf8').subarray(0, 32)]).toString('latin1');
  record('M06_rfc6962_domain_and_odd_tree_tamper', (
    verifyInclusionProof(leaves7[6], 6, 7, proofIdx6, root7) === true &&
    verifyInclusionProof(leaves7[6], 6, 7, tamperedProof6, root7) === false &&
    verifyInclusionProof(leaves7[6], 5, 7, proofIdx6, root7) === false &&
    verifyInclusionProof(fakeLeaf, 0, 7, baseBundle.certificate.proofs[0], root7) === false
  ), true);

  const m07Sig = clonePlain(baseBundle); m07Sig.certificate.signatureHex = flipLastHexNibble(m07Sig.certificate.signatureHex);
  const m07Jcs = clonePlain(baseBundle); m07Jcs.certificate.leavesObjects[5].tranches[0].amountDec = '9999.99';
  const m07Spoof = clonePlain(baseBundle); m07Spoof.totalReleasedBase = { rat: '999999/1', dec: '999999.00' };
  record('M07_ed25519_and_jcs_payload_tamper', (
    verifyMilestoneCertificate(m07Sig, { trustedPublicKeyPem: trustedPubPem }) === false &&
    verifyMilestoneCertificate(m07Jcs, { trustedPublicKeyPem: trustedPubPem }) === false &&
    verifyMilestoneCertificate(m07Spoof, { trustedPublicKeyPem: trustedPubPem }) === false
  ), true);

  let badTrancheCaught = false, badFxCaught = false;
  try {
    const badTr = clonePlain(baseInput);
    badTr.tranches = [{ name: 'engineering_delivery', share: '1/2' }, { name: 'qa_security_reserve', share: '1/3' }];
    evaluateMilestoneEscrowGate(badTr, keyPair);
  } catch (_e) { badTrancheCaught = true; }
  try {
    const badFx = clonePlain(baseInput);
    badFx.ledger.fxRatesToBase.EUR = '0';
    evaluateMilestoneEscrowGate(badFx, keyPair);
  } catch (_e) { badFxCaught = true; }
  record('M08_invalid_tranche_weights_and_nonpositive_fx', badTrancheCaught && badFxCaught, true);

  const elapsedNs = process.hrtime.bigint() - t0;
  record('execution_under_150ms', elapsedNs < 150000000n, false);

  return deepFreeze({
    schemaVersion: SCHEMA_VERSION,
    allPassed: checks.every((c) => c.passed) && mutantsKilled === 8,
    mutantsKilled, totalMutants: 8,
    elapsedMs: Number(elapsedNs / 1000000n),
    checks
  });
}

module.exports = Object.freeze({
  RationalQ, reconcileMultiCurrencyEpic, auditTeamworkGraphDag, scanReleaseMetadataSanctuary,
  canonicalizeJcs, buildRfc6962MerkleTree, generateInclusionProof, verifyInclusionProof,
  evaluateMilestoneEscrowGate, verifyMilestoneCertificate, runSelfTests
});

if (require.main === module) {
  const res = runSelfTests();
  if (!res.allPassed || res.mutantsKilled !== 8) throw new Error(`SELF_TEST_FAILURE:${canonicalizeJcs(res)}`);
  console.log(canonicalizeJcs(res));
}
