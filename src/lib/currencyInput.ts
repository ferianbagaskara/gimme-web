import type { CurrencyCode } from '../types/game';

export interface CurrencySeparators {
  group: '.' | ',';
  decimal: ',' | '.';
}

export interface PriceInputOptions {
  /**
   * When true, a single group-style separator followed by 1-2 digits
   * (e.g. "28333.33" or "59.99" pasted into IDR) is treated as a decimal separator.
   */
  allowAlternateDecimal?: boolean;
}

export function getCurrencySeparators(currency: CurrencyCode): CurrencySeparators {
  if (currency === 'IDR' || currency === 'EUR') {
    return { group: '.', decimal: ',' };
  }
  return { group: ',', decimal: '.' };
}

function isNegativeInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return /^(?:(?:Rp|IDR|USD|EUR|GBP|JPY|\$|€|£|¥)\s*)?-/.test(trimmed);
}

interface AnalyzedParts {
  intDigits: string;
  decDigits: string;
  hasDecimal: boolean;
  decimalIndexInRaw: number;
}

function analyzeRawInput(
  raw: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): AnalyzedParts {
  const { group, decimal } = getCurrencySeparators(currency);
  const allowAlt = Boolean(options?.allowAlternateDecimal);

  // Build index map of cleaned characters (digits, '.', ',') back to raw string indices.
  let cleaned = '';
  const rawIndices: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || ch === '.' || ch === ',') {
      cleaned += ch;
      rawIndices.push(i);
    }
  }

  if (!cleaned) {
    return { intDigits: '', decDigits: '', hasDecimal: false, decimalIndexInRaw: -1 };
  }

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  let decimalIndexInCleaned = -1;

  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator; all others are group separators.
    decimalIndexInCleaned = Math.max(cleaned.lastIndexOf('.'), cleaned.lastIndexOf(','));
  } else if (cleaned.includes(decimal)) {
    decimalIndexInCleaned = cleaned.indexOf(decimal);
  } else if (cleaned.includes(group)) {
    const parts = cleaned.split(group);
    if (parts.length === 2) {
      const before = parts[0];
      const after = parts[1];
      const looksLikeDecimal =
        after.length >= 1 &&
        after.length <= 2 &&
        (before.length > 3 || before === '0' || allowAlt);
      if (looksLikeDecimal) {
        decimalIndexInCleaned = before.length;
      }
    }
  }

  if (decimalIndexInCleaned === -1) {
    const intDigits = cleaned.replace(/\D/g, '');
    return { intDigits, decDigits: '', hasDecimal: false, decimalIndexInRaw: -1 };
  }

  const intDigits = cleaned.slice(0, decimalIndexInCleaned).replace(/\D/g, '');
  const decDigits = cleaned.slice(decimalIndexInCleaned + 1).replace(/\D/g, '').slice(0, 2);

  return {
    intDigits,
    decDigits,
    hasDecimal: true,
    decimalIndexInRaw: rawIndices[decimalIndexInCleaned] ?? -1,
  };
}

function groupIntegerDigits(digits: string, group: '.' | ','): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, group);
}

export function formatPriceInput(
  raw: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): string {
  const { group, decimal } = getCurrencySeparators(currency);
  const { intDigits, decDigits, hasDecimal } = analyzeRawInput(raw, currency, options);

  if (!intDigits && !hasDecimal) {
    return '';
  }

  let normalizedInt = intDigits.replace(/^0+(?=\d)/, '');
  if (!normalizedInt) {
    normalizedInt = '0';
  }

  const groupedInt = groupIntegerDigits(normalizedInt, group);
  if (!hasDecimal) {
    return groupedInt;
  }
  return `${groupedInt}${decimal}${decDigits}`;
}

export function formatNumberForPriceInput(value: number, currency: CurrencyCode): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0';
  }
  const { decimal } = getCurrencySeparators(currency);
  const rounded = Math.round(value * 100) / 100;
  const raw = rounded.toString().replace('.', decimal);
  return formatPriceInput(raw, currency);
}

export function parsePriceInput(raw: string, currency: CurrencyCode): number {
  if (!raw || isNegativeInput(raw)) {
    return 0;
  }
  const { intDigits, decDigits, hasDecimal } = analyzeRawInput(raw, currency, {
    allowAlternateDecimal: true,
  });

  if (!intDigits && !decDigits) {
    return 0;
  }

  const canonical = `${intDigits || '0'}${hasDecimal && decDigits ? `.${decDigits}` : ''}`;
  const num = Number(canonical);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.round(num * 100) / 100;
}

export function computeCaretPosition(
  raw: string,
  rawCaret: number,
  formatted: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): number {
  const { decimal } = getCurrencySeparators(currency);
  const { decimalIndexInRaw } = analyzeRawInput(raw, currency, options);
  const clampedCaret = Math.max(0, Math.min(rawCaret, raw.length));

  let significantCount = 0;
  for (let i = 0; i < clampedCaret; i += 1) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || i === decimalIndexInRaw) {
      significantCount += 1;
    }
  }

  if (significantCount === 0) {
    return 0;
  }

  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || ch === decimal) {
      seen += 1;
      if (seen === significantCount) {
        return i + 1;
      }
    }
  }

  return formatted.length;
}
