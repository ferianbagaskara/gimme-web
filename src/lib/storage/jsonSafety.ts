export const MAX_JSON_BYTES = 10 * 1024 * 1024; // 10 MiB

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const textEncoder = new TextEncoder();
const strictUtf8Decoder = new TextDecoder('utf-8', { fatal: true });

export function getUtf8ByteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

export function assertJsonSizeWithinLimit(rawText: string, maxBytes: number = MAX_JSON_BYTES): void {
  const bytes = getUtf8ByteLength(rawText);
  if (bytes > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new RangeError(`JSON file exceeds the ${limitMb} MiB safety limit.`);
  }
}

/**
 * Checks Blob/File byte size BEFORE reading any content, then decodes UTF-8 strictly.
 */
export async function readFileTextStrictUtf8(
  blob: Blob,
  maxBytes: number = MAX_JSON_BYTES
): Promise<string> {
  const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
  if (typeof blob.size === 'number' && blob.size > maxBytes) {
    throw new RangeError(`JSON file exceeds the ${limitMb} MiB safety limit.`);
  }
  const buffer = await blob.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    throw new RangeError(`JSON file exceeds the ${limitMb} MiB safety limit.`);
  }
  try {
    return strictUtf8Decoder.decode(buffer);
  } catch {
    throw new SyntaxError('Invalid UTF-8 encoding in JSON file.');
  }
}

function assertNoDuplicateKeys(rawText: string): void {
  const len = rawText.length;
  let pos = 0;

  function skipWs(): void {
    while (pos < len) {
      const code = rawText.charCodeAt(pos);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
        pos += 1;
      } else {
        break;
      }
    }
  }

  function parseString(): string {
    if (rawText.charCodeAt(pos) !== 0x22) {
      throw new SyntaxError(`Expected string at position ${pos}.`);
    }
    const start = pos;
    pos += 1;
    while (pos < len) {
      const code = rawText.charCodeAt(pos);
      if (code === 0x22) {
        pos += 1;
        return JSON.parse(rawText.slice(start, pos)) as string;
      }
      if (code === 0x5c) {
        pos += 1;
        if (pos >= len) {
          throw new SyntaxError('Unterminated escape sequence in JSON string.');
        }
        const esc = rawText.charCodeAt(pos);
        if (esc === 0x75) {
          pos += 5;
        } else {
          pos += 1;
        }
        continue;
      }
      if (code < 0x20) {
        throw new SyntaxError(`Unescaped control character in JSON string at position ${pos}.`);
      }
      pos += 1;
    }
    throw new SyntaxError('Unterminated string in JSON input.');
  }

  function scanLiteral(literal: string): void {
    if (rawText.startsWith(literal, pos)) {
      pos += literal.length;
      return;
    }
    throw new SyntaxError(`Unexpected token in JSON at position ${pos}.`);
  }

  function scanNumber(): void {
    const start = pos;
    if (rawText.charCodeAt(pos) === 0x2d) pos += 1;
    if (rawText.charCodeAt(pos) === 0x30) {
      pos += 1;
    } else if (rawText.charCodeAt(pos) >= 0x31 && rawText.charCodeAt(pos) <= 0x39) {
      while (pos < len && rawText.charCodeAt(pos) >= 0x30 && rawText.charCodeAt(pos) <= 0x39) {
        pos += 1;
      }
    } else {
      throw new SyntaxError(`Invalid number in JSON at position ${start}.`);
    }
    if (rawText.charCodeAt(pos) === 0x2e) {
      pos += 1;
      const fracStart = pos;
      while (pos < len && rawText.charCodeAt(pos) >= 0x30 && rawText.charCodeAt(pos) <= 0x39) {
        pos += 1;
      }
      if (pos === fracStart) {
        throw new SyntaxError(`Invalid fraction in JSON number at position ${start}.`);
      }
    }
    const exp = rawText.charCodeAt(pos);
    if (exp === 0x65 || exp === 0x45) {
      pos += 1;
      const sign = rawText.charCodeAt(pos);
      if (sign === 0x2b || sign === 0x2d) pos += 1;
      const expStart = pos;
      while (pos < len && rawText.charCodeAt(pos) >= 0x30 && rawText.charCodeAt(pos) <= 0x39) {
        pos += 1;
      }
      if (pos === expStart) {
        throw new SyntaxError(`Invalid exponent in JSON number at position ${start}.`);
      }
    }
  }

  function scanValue(path: string, depth: number): void {
    if (depth > 64) {
      throw new SyntaxError('JSON nesting depth exceeds safety limit.');
    }
    skipWs();
    if (pos >= len) {
      throw new SyntaxError('Unexpected end of JSON input.');
    }
    const ch = rawText.charCodeAt(pos);
    if (ch === 0x7b) {
      // '{'
      pos += 1;
      skipWs();
      if (rawText.charCodeAt(pos) === 0x7d) {
        pos += 1;
        return;
      }
      const seenKeys = new Set<string>();
      while (pos < len) {
        skipWs();
        const key = parseString();
        if (DANGEROUS_KEYS.has(key)) {
          throw new SyntaxError(`Dangerous JSON key "${key}" is not allowed at ${path}.`);
        }
        const nextPath = path === '$' ? `$.${key}` : `${path}.${key}`;
        if (seenKeys.has(key)) {
          throw new SyntaxError(`Duplicate JSON key "${key}" at ${path}.`);
        }
        seenKeys.add(key);
        skipWs();
        if (rawText.charCodeAt(pos) !== 0x3a) {
          throw new SyntaxError(`Expected ":" after key "${key}" at position ${pos}.`);
        }
        pos += 1;
        scanValue(nextPath, depth + 1);
        skipWs();
        const sep = rawText.charCodeAt(pos);
        if (sep === 0x2c) {
          pos += 1;
          continue;
        }
        if (sep === 0x7d) {
          pos += 1;
          return;
        }
        throw new SyntaxError(`Expected "," or "}" in JSON object at position ${pos}.`);
      }
      throw new SyntaxError('Unterminated JSON object.');
    }
    if (ch === 0x5b) {
      // '['
      pos += 1;
      skipWs();
      if (rawText.charCodeAt(pos) === 0x5d) {
        pos += 1;
        return;
      }
      let idx = 0;
      while (pos < len) {
        scanValue(`${path}[${idx}]`, depth + 1);
        idx += 1;
        skipWs();
        const sep = rawText.charCodeAt(pos);
        if (sep === 0x2c) {
          pos += 1;
          continue;
        }
        if (sep === 0x5d) {
          pos += 1;
          return;
        }
        throw new SyntaxError(`Expected "," or "]" in JSON array at position ${pos}.`);
      }
      throw new SyntaxError('Unterminated JSON array.');
    }
    if (ch === 0x22) {
      parseString();
      return;
    }
    if (ch === 0x74) {
      scanLiteral('true');
      return;
    }
    if (ch === 0x66) {
      scanLiteral('false');
      return;
    }
    if (ch === 0x6e) {
      scanLiteral('null');
      return;
    }
    if (ch === 0x2d || (ch >= 0x30 && ch <= 0x39)) {
      scanNumber();
      return;
    }
    throw new SyntaxError(`Unexpected token in JSON at position ${pos}.`);
  }

  scanValue('$', 0);
  skipWs();
  if (pos !== len) {
    throw new SyntaxError(`Unexpected trailing content in JSON at position ${pos}.`);
  }
}

/**
 * Parses JSON strictly, rejecting oversized payloads and duplicate object keys at any depth.
 */
export function parseJsonStrictNoDuplicateKeys(
  rawText: string,
  maxBytes: number = MAX_JSON_BYTES
): unknown {
  assertJsonSizeWithinLimit(rawText, maxBytes);
  // Let native JSON.parse run first for standard syntax messages when input is malformed.
  const parsed: unknown = JSON.parse(rawText);
  assertNoDuplicateKeys(rawText);
  return parsed;
}
