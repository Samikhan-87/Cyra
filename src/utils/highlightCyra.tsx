import type { ReactNode } from 'react';
import {
  CYRA_BOOLEAN_LITERALS,
  CYRA_BUILTIN_FUNCTIONS,
  CYRA_DATA_TYPES,
  CYRA_KEYWORDS,
  CYRA_WORD_OPERATORS,
  DELIMITERS,
} from '../compiler/lexer/TokenTypes';

export interface HighlightOptions {
  forEditor?: boolean;
}

// Exact `cyra-dark` palette from src/language/cyra-language.ts
const STUDIO_COLORS = {
  keyword: '#8B7CFF',
  dataType: '#38BDF8',
  builtin: '#C084FC',
  boolean: '#F59E0B',
  identifier: '#E2E8F0',
  number: '#34D399',
  string: '#FBBF24',
  operator: '#38BDF8',
  delimiter: '#94A3B8',
  comment: '#64748B',
  invalid: '#F87171',
} as const;

const isDigit = (ch: string) => ch >= '0' && ch <= '9';
const isIdentStart = (ch: string) =>
  (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
const isIdentPart = (ch: string) => isIdentStart(ch) || isDigit(ch);
const isWhitespace = (ch: string) =>
  ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';

/**
 * Single-pass lightweight CYRA syntax highlighter reproducing Studio `cyra-dark` colors.
 * Preserves 100% of original characters & whitespace for exact <textarea> caret alignment.
 */
export function highlightCyraCode(
  code: string,
  options: HighlightOptions = {}
): ReactNode[] {
  const { forEditor = false } = options;
  const nodes: ReactNode[] = [];
  const len = code.length;
  let i = 0;
  let key = 0;

  const pushSpan = (
    text: string,
    color: string,
    bold = false,
    italic = false
  ) => {
    nodes.push(
      <span
        key={key++}
        style={{
          color,
          fontWeight: !forEditor && bold ? 600 : undefined,
          fontStyle: !forEditor && italic ? 'italic' : undefined,
        }}
      >
        {text}
      </span>
    );
  };

  while (i < len) {
    const ch = code[i];

    // 1. Whitespace run (plain string to keep DOM minimal & align 1:1)
    if (isWhitespace(ch)) {
      const start = i;
      while (i < len && isWhitespace(code[i])) i++;
      nodes.push(code.slice(start, i));
      continue;
    }

    // 2. Single-line comment // ...
    if (ch === '/' && code[i + 1] === '/') {
      const start = i;
      while (i < len && code[i] !== '\n') i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.comment, false, true);
      continue;
    }

    // 3. Multi-line comment /* ... */
    if (ch === '/' && code[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) {
        i++;
      }
      if (i < len) i += 2;
      pushSpan(code.slice(start, i), STUDIO_COLORS.comment, false, true);
      continue;
    }

    // 4. String literal "..." (stop before newline if unterminated while typing)
    if (ch === '"') {
      const start = i;
      i++;
      while (i < len && code[i] !== '"' && code[i] !== '\n') {
        if (code[i] === '\\' && i + 1 < len && code[i + 1] !== '\n') {
          i += 2;
        } else {
          i++;
        }
      }
      if (i < len && code[i] === '"') i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.string);
      continue;
    }

    // 5. Character literal '...'
    if (ch === "'") {
      const start = i;
      i++;
      while (i < len && code[i] !== "'" && code[i] !== '\n') {
        if (code[i] === '\\' && i + 1 < len && code[i + 1] !== '\n') {
          i += 2;
        } else {
          i++;
        }
      }
      if (i < len && code[i] === "'") i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.string);
      continue;
    }

    // 6. Numeric literal (\d+(\.\d+)?)
    if (isDigit(ch)) {
      const start = i;
      while (i < len && isDigit(code[i])) i++;
      if (code[i] === '.' && i + 1 < len && isDigit(code[i + 1])) {
        i++;
        while (i < len && isDigit(code[i])) i++;
      }
      pushSpan(code.slice(start, i), STUDIO_COLORS.number);
      continue;
    }

    // 7. Word tokens (reserved keywords, data types, built-ins, booleans, cyber operators, identifiers)
    if (isIdentStart(ch)) {
      const start = i;
      while (i < len && isIdentPart(code[i])) i++;
      const word = code.slice(start, i);

      if (CYRA_KEYWORDS.has(word)) {
        pushSpan(word, STUDIO_COLORS.keyword, true);
      } else if (CYRA_DATA_TYPES.has(word)) {
        pushSpan(word, STUDIO_COLORS.dataType, true);
      } else if (CYRA_BUILTIN_FUNCTIONS.has(word)) {
        pushSpan(word, STUDIO_COLORS.builtin);
      } else if (CYRA_BOOLEAN_LITERALS.has(word)) {
        pushSpan(word, STUDIO_COLORS.boolean, true);
      } else if (CYRA_WORD_OPERATORS.has(word)) {
        pushSpan(word, STUDIO_COLORS.operator, true);
      } else {
        pushSpan(word, STUDIO_COLORS.identifier);
      }
      continue;
    }

    // 8. Assignment operator `=`
    if (ch === '=') {
      pushSpan('=', STUDIO_COLORS.operator, true);
      i++;
      continue;
    }

    // 9. Delimiters
    if (DELIMITERS.has(ch)) {
      pushSpan(ch, STUDIO_COLORS.delimiter);
      i++;
      continue;
    }

    // 10. Unrecognized / deprecated C++ symbol (+, -, *, /, <, >, !, &, |, @, $, etc.)
    pushSpan(ch, STUDIO_COLORS.invalid, true);
    i++;
  }

  return nodes;
}

const CPP_KEYWORDS = new Set<string>([
  'if',
  'else',
  'for',
  'while',
  'return',
  'namespace',
  'using',
]);

const CPP_TYPES = new Set<string>([
  'int',
  'double',
  'float',
  'bool',
  'string',
  'void',
  'char',
]);

const CPP_BUILTINS = new Set<string>(['cout', 'cin', 'endl', 'std']);
const CPP_BOOLEANS = new Set<string>(['true', 'false']);

/**
 * Lightweight C++ comparison snippet highlighter in matching dark-studio tones.
 */
export function highlightCppCode(code: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const len = code.length;
  let i = 0;
  let key = 0;

  const pushSpan = (text: string, color: string, bold = false) => {
    nodes.push(
      <span key={key++} style={{ color, fontWeight: bold ? 600 : undefined }}>
        {text}
      </span>
    );
  };

  while (i < len) {
    const ch = code[i];

    if (isWhitespace(ch)) {
      const start = i;
      while (i < len && isWhitespace(code[i])) i++;
      nodes.push(code.slice(start, i));
      continue;
    }

    if (ch === '/' && code[i + 1] === '/') {
      const start = i;
      while (i < len && code[i] !== '\n') i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.comment);
      continue;
    }

    if (ch === '"') {
      const start = i;
      i++;
      while (i < len && code[i] !== '"' && code[i] !== '\n') {
        if (code[i] === '\\' && i + 1 < len) i += 2;
        else i++;
      }
      if (i < len && code[i] === '"') i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.string);
      continue;
    }

    if (isDigit(ch)) {
      const start = i;
      while (i < len && (isDigit(code[i]) || code[i] === '.')) i++;
      pushSpan(code.slice(start, i), STUDIO_COLORS.number);
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      while (i < len && isIdentPart(code[i])) i++;
      const word = code.slice(start, i);
      if (CPP_KEYWORDS.has(word)) {
        pushSpan(word, STUDIO_COLORS.keyword, true);
      } else if (CPP_TYPES.has(word)) {
        pushSpan(word, STUDIO_COLORS.dataType, true);
      } else if (CPP_BUILTINS.has(word)) {
        pushSpan(word, STUDIO_COLORS.builtin);
      } else if (CPP_BOOLEANS.has(word)) {
        pushSpan(word, STUDIO_COLORS.boolean, true);
      } else {
        pushSpan(word, '#CBD5E1');
      }
      continue;
    }

    if ('=<>!+-*/%&|'.includes(ch)) {
      pushSpan(ch, STUDIO_COLORS.operator);
      i++;
      continue;
    }

    pushSpan(ch, STUDIO_COLORS.delimiter);
    i++;
  }

  return nodes;
}
