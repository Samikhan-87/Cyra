import type { OperatorCategory, TokenType } from './TokenTypes';

export interface Token {
  index: number;
  type: TokenType;
  lexeme: string;
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
  operatorCategory?: OperatorCategory;
  dfaState?: string;
}

export interface LexerSummary {
  totalTokens: number;
  reservedWords: number;
  keywords: number;
  dataTypes: number;
  identifiers: number;
  operators: number;
  delimiters: number;
  integerLiterals: number;
  decimalLiterals: number;
  stringLiterals: number;
  charLiterals: number;
  booleanLiterals: number;
  commentsSkipped: number;
  lexicalErrors: number;
}
