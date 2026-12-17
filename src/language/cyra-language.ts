import type { Monaco } from '@monaco-editor/react';

let cyraRegistered = false;

export function registerCyraLanguage(monaco: Monaco): void {
  if (cyraRegistered) return;
  cyraRegistered = true;

  monaco.languages.register({ id: 'cyra' });

  monaco.languages.setLanguageConfiguration('cyra', {
    comments: {
      lineComment: '//',
      blockComment: ['/*', '*/'],
    },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
  });

  monaco.languages.setMonarchTokensProvider('cyra', {
    keywords: ['module', 'define', 'guard', 'fallback', 'cycle', 'scan'],
    typeKeywords: ['num', 'dec', 'text', 'bool'],
    booleans: ['allow', 'deny'],
    builtins: ['emit', 'ask', 'relay', 'span', 'encode'],
    wordOperators: [
      'boost',
      'drain',
      'amp',
      'split',
      'rem',
      'match',
      'mismatch',
      'over',
      'under',
      'atleast',
      'atmost',
      'and',
      'or',
      'invert',
      'bump',
      'drop',
    ],

    operators: ['='],
    symbols: /[=><!~?:&|+\-*/^%]+/,
    escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4})/,

    tokenizer: {
      root: [
        [
          /[a-zA-Z_][\w]*/,
          {
            cases: {
              '@keywords': 'keyword',
              '@typeKeywords': 'type',
              '@booleans': 'constant.language',
              '@builtins': 'support.function',
              '@wordOperators': 'operator',
              '@default': 'identifier',
            },
          },
        ],
        { include: '@whitespace' },
        [/[{}()[\]]/, '@brackets'],
        [/[;,.]/, 'delimiter'],
        [/\d+\.\d+/, 'number.float'],
        [/\d+/, 'number'],
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/"/, { token: 'string.quote', bracket: '@open', next: '@string' }],
        [/'[^\\']'/, 'string.char'],
        [/(')(@escapes)(')/, ['string.char', 'string.escape', 'string.char']],
        [
          /@symbols/,
          {
            cases: {
              '@operators': 'operator',
              '@default': '',
            },
          },
        ],
      ],
      string: [
        [/[^\\"]+/, 'string'],
        [/@escapes/, 'string.escape'],
        [/\\./, 'string.escape.invalid'],
        [/"/, { token: 'string.quote', bracket: '@close', next: '@pop' }],
      ],
      whitespace: [
        [/[ \t\r\n]+/, 'white'],
        [/\/\*/, 'comment', '@comment'],
        [/\/\/.*$/, 'comment'],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\/\*/, 'comment', '@push'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
    },
  });

  monaco.editor.defineTheme('cyra-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '8B7CFF', fontStyle: 'bold' },
      { token: 'type', foreground: '38BDF8', fontStyle: 'bold' },
      { token: 'support.function', foreground: 'C084FC' },
      { token: 'constant.language', foreground: 'F59E0B', fontStyle: 'bold' },
      { token: 'identifier', foreground: 'E2E8F0' },
      { token: 'number', foreground: '34D399' },
      { token: 'number.float', foreground: '34D399' },
      { token: 'string', foreground: 'FBBF24' },
      { token: 'string.quote', foreground: 'FBBF24' },
      { token: 'string.char', foreground: 'FBBF24' },
      { token: 'operator', foreground: '38BDF8', fontStyle: 'bold' },
      { token: 'delimiter', foreground: '94A3B8' },
      { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#0A0B10',
      'editor.foreground': '#E4E4EC',
      'editorLineNumber.foreground': '#4A4D5E',
      'editorLineNumber.activeForeground': '#A79BFF',
      'editor.lineHighlightBackground': '#18182688',
      'editor.selectionBackground': '#8B7CFF38',
      'editorCursor.foreground': '#A79BFF',
      'editorIndentGuide.background1': '#1D1E2C',
    },
  });

  monaco.editor.defineTheme('cyra-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '6D28D9', fontStyle: 'bold' },
      { token: 'type', foreground: '0284C7', fontStyle: 'bold' },
      { token: 'support.function', foreground: '9333EA' },
      { token: 'constant.language', foreground: 'D97706' },
      { token: 'operator', foreground: '0369A1', fontStyle: 'bold' },
      { token: 'number', foreground: '059669' },
      { token: 'string', foreground: 'B45309' },
      { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#F8FAFC',
    },
  });
}
