/**
 * CYRA Lexical Analyzer (Scanner)
 *
 * Inspired by C++ lexical conventions:
 *  - Supports C++-style single-line (//) and multi-line (/* ... *\/) comments
 *  - Applies longest-match scanning for C++-style multi-character operators (>=, <=, ==, !=, &&, ||, ++, --, +=, etc.)
 *  - Recognizes CYRA's 10 C++-inspired reserved words, literals, identifiers, and delimiters
 */

import type { Diagnostic } from '../diagnostics/Diagnostic';
import type { DFATraceStep } from './DFA';
import type { LexerSummary, Token } from './Token';
import {
  CYRA_BOOLEAN_LITERALS,
  CYRA_DATA_TYPES,
  CYRA_KEYWORDS,
  DELIMITERS,
  OPERATOR_CATEGORIES,
  type TokenType,
} from './TokenTypes';

export interface LexerResult {
  tokens: Token[];
  errors: Diagnostic[];
  summary: LexerSummary;
  dfaTrace: DFATraceStep[];
  traversedStates: Set<string>;
  traversedEdges: Set<string>;
  errorStates: Set<string>;
  durationMs: number;
}

export class Lexer {
  private source: string;
  private pos = 0;
  private line = 1;
  private col = 1;
  private tokens: Token[] = [];
  private errors: Diagnostic[] = [];
  private dfaTrace: DFATraceStep[] = [];
  private traversedStates = new Set<string>(['q0']);
  private traversedEdges = new Set<string>();
  private errorStates = new Set<string>();
  private commentsSkipped = 0;
  private traceStep = 0;
  private errorCounter = 0;

  constructor(source: string) {
    this.source = source;
  }

  private peek(offset = 0): string {
    const idx = this.pos + offset;
    return idx < this.source.length ? this.source[idx] : '\0';
  }

  private advance(): string {
    const ch = this.source[this.pos] ?? '\0';
    this.pos++;
    if (ch === '\n') {
      this.line++;
      this.col = 1;
    } else {
      this.col++;
    }
    return ch;
  }

  private isAlpha(ch: string): boolean {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }

  private isDigit(ch: string): boolean {
    return ch >= '0' && ch <= '9';
  }

  private isAlphaNumeric(ch: string): boolean {
    return this.isAlpha(ch) || this.isDigit(ch);
  }

  private isWhitespace(ch: string): boolean {
    return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
  }

  private recordTransition(
    fromState: string,
    toState: string,
    input: string,
    action: string,
    lexeme: string,
    tokenType: string,
    line: number,
    column: number,
    isError = false
  ): void {
    this.traversedStates.add(fromState);
    this.traversedStates.add(toState);
    this.traversedEdges.add(`${fromState}->${toState}`);
    if (isError || toState === 'qERR') {
      this.errorStates.add('qERR');
    }
    this.traceStep++;
    this.dfaTrace.push({
      step: this.traceStep,
      fromState,
      input,
      toState,
      action,
      lexeme,
      tokenType,
      line,
      column,
      isError,
    });
  }

  private addError(
    code: string,
    message: string,
    line: number,
    column: number,
    lexeme: string,
    suggestion?: string
  ): void {
    this.errorCounter++;
    this.errors.push({
      id: `LEX-${this.errorCounter}`,
      phase: 'lexical',
      severity: 'error',
      code,
      message,
      line,
      column,
      endLine: line,
      endColumn: column + Math.max(1, lexeme.length),
      lexeme,
      suggestion,
    });
  }

  private addToken(
    type: TokenType,
    lexeme: string,
    line: number,
    column: number,
    startOffset: number,
    endOffset: number,
    dfaState: string
  ): void {
    const token: Token = {
      index: this.tokens.length + 1,
      type,
      lexeme,
      line,
      column,
      startOffset,
      endOffset,
      dfaState,
    };
    if (type === 'OPERATOR') {
      token.operatorCategory = OPERATOR_CATEGORIES[lexeme];
    }
    this.tokens.push(token);
  }

  public tokenize(): LexerResult {
    const startTime = performance.now();

    while (this.pos < this.source.length) {
      const ch = this.peek();
      const startLine = this.line;
      const startCol = this.col;
      const startOffset = this.pos;

      // 1. Whitespace (q0 -> q8)
      if (this.isWhitespace(ch)) {
        while (this.pos < this.source.length && this.isWhitespace(this.peek())) {
          this.advance();
        }
        this.traversedStates.add('q8');
        this.traversedEdges.add('q0->q8');
        continue;
      }

      // 2. Identifiers, Keywords, Data Types, Booleans (q0 -> q1)
      if (this.isAlpha(ch)) {
        let lexeme = '';
        lexeme += this.advance();
        this.traversedStates.add('q1');
        this.traversedEdges.add('q0->q1');

        while (this.pos < this.source.length && this.isAlphaNumeric(this.peek())) {
          lexeme += this.advance();
          this.traversedEdges.add('q1->q1');
        }

        let tokenType: TokenType = 'IDENTIFIER';
        if (CYRA_KEYWORDS.has(lexeme)) {
          tokenType = 'KEYWORD';
        } else if (CYRA_DATA_TYPES.has(lexeme)) {
          tokenType = 'DATA_TYPE';
        } else if (CYRA_BOOLEAN_LITERALS.has(lexeme)) {
          tokenType = 'BOOLEAN';
        }

        this.addToken(tokenType, lexeme, startLine, startCol, startOffset, this.pos, 'q1');
        this.recordTransition(
          'q0',
          'q1',
          lexeme[0],
          `Recognized ${tokenType}`,
          lexeme,
          tokenType,
          startLine,
          startCol
        );
        continue;
      }

      // 3. Numbers: Integer (q2) and Decimal (q3)
      if (this.isDigit(ch)) {
        let lexeme = '';
        lexeme += this.advance();
        this.traversedStates.add('q2');
        this.traversedEdges.add('q0->q2');

        while (this.pos < this.source.length && this.isDigit(this.peek())) {
          lexeme += this.advance();
          this.traversedEdges.add('q2->q2');
        }

        if (this.peek() === '.') {
          // Check if next char after dot is a digit
          if (this.isDigit(this.peek(1))) {
            lexeme += this.advance(); // consume '.'
            this.traversedStates.add('q2_dot');
            this.traversedEdges.add('q2->q2_dot');

            lexeme += this.advance(); // first digit after dot
            this.traversedStates.add('q3');
            this.traversedEdges.add('q2_dot->q3');

            while (this.pos < this.source.length && this.isDigit(this.peek())) {
              lexeme += this.advance();
              this.traversedEdges.add('q3->q3');
            }

            // Check for multiple decimal points like 12.34.56
            if (this.peek() === '.') {
              while (
                this.pos < this.source.length &&
                (this.isDigit(this.peek()) || this.peek() === '.')
              ) {
                lexeme += this.advance();
              }
              this.recordTransition(
                'q3',
                'qERR',
                '.',
                'Multiple decimal points in number',
                lexeme,
                'LEXICAL_ERROR',
                startLine,
                startCol,
                true
              );
              this.addError(
                'LEX004',
                `Malformed decimal constant '${lexeme}' contains multiple decimal points.`,
                startLine,
                startCol,
                lexeme,
                'Remove the extra decimal point.'
              );
              continue;
            }

            if (this.isAlpha(this.peek())) {
              while (this.pos < this.source.length && this.isAlphaNumeric(this.peek())) {
                lexeme += this.advance();
              }
              this.recordTransition(
                'q3',
                'qERR',
                lexeme,
                'Unexpected letter in decimal constant',
                lexeme,
                'LEXICAL_ERROR',
                startLine,
                startCol,
                true
              );
              this.addError(
                'LEX004',
                `Malformed numeric constant '${lexeme}': unexpected letter in number.`,
                startLine,
                startCol,
                lexeme,
                'Separate the number and identifier or start identifiers with a letter.'
              );
              continue;
            }

            this.addToken('DECIMAL', lexeme, startLine, startCol, startOffset, this.pos, 'q3');
            this.recordTransition(
              'q2_dot',
              'q3',
              lexeme,
              'Recognized DECIMAL literal',
              lexeme,
              'DECIMAL',
              startLine,
              startCol
            );
            continue;
          } else {
            // Trailing dot like `12.`
            lexeme += this.advance();
            this.traversedStates.add('q2_dot');
            this.traversedEdges.add('q2->q2_dot');
            this.recordTransition(
              'q2_dot',
              'qERR',
              this.peek(),
              'Malformed decimal literal missing fractional digits',
              lexeme,
              'LEXICAL_ERROR',
              startLine,
              startCol,
              true
            );
            this.addError(
              'LEX004',
              `Malformed decimal constant '${lexeme}': expected digits after '.'.`,
              startLine,
              startCol,
              lexeme,
              `Add fractional digits (e.g., ${lexeme}0) or remove '.'.`
            );
            continue;
          }
        }

        if (this.isAlpha(this.peek())) {
          while (this.pos < this.source.length && this.isAlphaNumeric(this.peek())) {
            lexeme += this.advance();
          }
          this.recordTransition(
            'q2',
            'qERR',
            lexeme,
            'Identifier cannot start with a digit',
            lexeme,
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX004',
            `Invalid token '${lexeme}': identifiers cannot start with a digit.`,
            startLine,
            startCol,
            lexeme,
            'Start identifiers with a letter or underscore, or separate numbers from letters.'
          );
          continue;
        }

        this.addToken('INTEGER', lexeme, startLine, startCol, startOffset, this.pos, 'q2');
        this.recordTransition(
          'q0',
          'q2',
          lexeme[0],
          'Recognized INTEGER literal',
          lexeme,
          'INTEGER',
          startLine,
          startCol
        );
        continue;
      }

      // 4. String Literal (q0 -> q4_open -> q4)
      if (ch === '"') {
        let lexeme = this.advance(); // opening "
        this.traversedStates.add('q4_open');
        this.traversedEdges.add('q0->q4_open');
        let closed = false;

        while (this.pos < this.source.length) {
          const next = this.peek();
          if (next === '\n') {
            break;
          }
          if (next === '\\') {
            lexeme += this.advance();
            this.traversedStates.add('q4_esc');
            this.traversedEdges.add('q4_open->q4_esc');
            if (this.pos < this.source.length && this.peek() !== '\n') {
              lexeme += this.advance();
              this.traversedEdges.add('q4_esc->q4_open');
            }
            continue;
          }
          if (next === '"') {
            lexeme += this.advance();
            this.traversedStates.add('q4');
            this.traversedEdges.add('q4_open->q4');
            closed = true;
            break;
          }
          lexeme += this.advance();
          this.traversedEdges.add('q4_open->q4_open');
        }

        if (!closed) {
          this.recordTransition(
            'q4_open',
            'qERR',
            'EOF/\\n',
            'Unterminated string literal',
            lexeme,
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX002',
            `Unterminated string literal starting at line ${startLine}, column ${startCol}.`,
            startLine,
            startCol,
            lexeme,
            'Add a closing double quote (").'
          );
          continue;
        }

        this.addToken('STRING', lexeme, startLine, startCol, startOffset, this.pos, 'q4');
        this.recordTransition(
          'q4_open',
          'q4',
          '"',
          'Recognized STRING literal',
          lexeme,
          'STRING',
          startLine,
          startCol
        );
        continue;
      }

      // 5. Character Literal (q0 -> q5_open -> q5_char -> q5)
      if (ch === "'") {
        let lexeme = this.advance(); // opening '
        this.traversedStates.add('q5_open');
        this.traversedEdges.add('q0->q5_open');

        if (this.pos >= this.source.length || this.peek() === '\n' || this.peek() === "'") {
          if (this.peek() === "'") {
            lexeme += this.advance();
          }
          this.recordTransition(
            'q5_open',
            'qERR',
            this.peek(),
            'Empty or unterminated character literal',
            lexeme,
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX003',
            `Invalid or empty character literal '${lexeme}'.`,
            startLine,
            startCol,
            lexeme,
            "Provide a single character inside single quotes, e.g., 'a'."
          );
          continue;
        }

        if (this.peek() === '\\') {
          lexeme += this.advance();
          this.traversedStates.add('q5_esc');
          this.traversedEdges.add('q5_open->q5_esc');
          if (this.pos < this.source.length && this.peek() !== '\n') {
            lexeme += this.advance();
            this.traversedStates.add('q5_char');
            this.traversedEdges.add('q5_esc->q5_char');
          }
        } else {
          lexeme += this.advance();
          this.traversedStates.add('q5_char');
          this.traversedEdges.add('q5_open->q5_char');
        }

        if (this.peek() === "'") {
          lexeme += this.advance();
          this.traversedStates.add('q5');
          this.traversedEdges.add('q5_char->q5');
          this.addToken('CHAR', lexeme, startLine, startCol, startOffset, this.pos, 'q5');
          this.recordTransition(
            'q5_char',
            'q5',
            "'",
            'Recognized CHAR literal',
            lexeme,
            'CHAR',
            startLine,
            startCol
          );
        } else {
          while (this.pos < this.source.length && this.peek() !== "'" && this.peek() !== '\n') {
            lexeme += this.advance();
          }
          if (this.peek() === "'") {
            lexeme += this.advance();
          }
          this.recordTransition(
            'q5_char',
            'qERR',
            lexeme,
            'Unterminated or multi-character literal',
            lexeme,
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX003',
            `Unterminated or invalid character literal '${lexeme}'.`,
            startLine,
            startCol,
            lexeme,
            'Character literals must contain exactly one character.'
          );
        }
        continue;
      }

      // 6. Comments & Division (/ , // , /* , /=)
      if (ch === '/') {
        const next = this.peek(1);
        if (next === '/') {
          // Single-line comment
          this.advance();
          this.advance();
          let comment = '//';
          this.traversedStates.add('q6');
          this.traversedEdges.add('q0->q6');
          this.traversedStates.add('q9');
          this.traversedEdges.add('q6->q9');
          while (this.pos < this.source.length && this.peek() !== '\n') {
            comment += this.advance();
            this.traversedEdges.add('q9->q9');
          }
          this.commentsSkipped++;
          this.recordTransition(
            'q6',
            'q9',
            '//',
            'Skipped single-line comment',
            comment,
            'COMMENT',
            startLine,
            startCol
          );
          continue;
        }

        if (next === '*') {
          // Multi-line comment
          this.advance();
          this.advance();
          let comment = '/*';
          this.traversedStates.add('q6');
          this.traversedEdges.add('q0->q6');
          this.traversedStates.add('q10');
          this.traversedEdges.add('q6->q10');
          let closed = false;

          while (this.pos < this.source.length) {
            const c = this.advance();
            comment += c;
            if (c === '*') {
              this.traversedStates.add('q11');
              this.traversedEdges.add('q10->q11');
              while (this.pos < this.source.length && this.peek() === '*') {
                comment += this.advance();
                this.traversedEdges.add('q11->q11');
              }
              if (this.peek() === '/') {
                comment += this.advance();
                this.traversedStates.add('q12');
                this.traversedEdges.add('q11->q12');
                closed = true;
                break;
              } else if (this.pos < this.source.length) {
                this.traversedEdges.add('q11->q10');
              }
            } else {
              this.traversedEdges.add('q10->q10');
            }
          }

          if (!closed) {
            this.recordTransition(
              'q10',
              'qERR',
              'EOF',
              'Unterminated block comment',
              comment.slice(0, 24),
              'LEXICAL_ERROR',
              startLine,
              startCol,
              true
            );
            this.addError(
              'LEX005',
              `Unterminated multi-line comment starting at line ${startLine}, column ${startCol}.`,
              startLine,
              startCol,
              '/*',
              'Add closing */ before end of file.'
            );
            continue;
          }

          this.commentsSkipped++;
          this.recordTransition(
            'q11',
            'q12',
            '*/',
            'Skipped multi-line comment',
            comment.length > 32 ? `${comment.slice(0, 29)}...` : comment,
            'COMMENT',
            startLine,
            startCol
          );
          continue;
        }
      }

      // 7. Logical && and ||
      if (ch === '&') {
        this.advance();
        this.traversedStates.add('q6_amp');
        this.traversedEdges.add('q0->q6_amp');
        if (this.peek() === '&') {
          this.advance();
          this.traversedStates.add('q6');
          this.traversedEdges.add('q6_amp->q6');
          this.addToken('OPERATOR', '&&', startLine, startCol, startOffset, this.pos, 'q6');
          this.recordTransition('q6_amp', 'q6', '&&', 'Recognized logical AND', '&&', 'OPERATOR', startLine, startCol);
        } else {
          this.recordTransition(
            'q6_amp',
            'qERR',
            this.peek(),
            'Invalid single & operator',
            '&',
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX001',
            "Unexpected character '&'. CYRA uses '&&' for logical AND.",
            startLine,
            startCol,
            '&',
            "Use '&&' for logical AND."
          );
        }
        continue;
      }

      if (ch === '|') {
        this.advance();
        this.traversedStates.add('q6_pipe');
        this.traversedEdges.add('q0->q6_pipe');
        if (this.peek() === '|') {
          this.advance();
          this.traversedStates.add('q6');
          this.traversedEdges.add('q6_pipe->q6');
          this.addToken('OPERATOR', '||', startLine, startCol, startOffset, this.pos, 'q6');
          this.recordTransition('q6_pipe', 'q6', '||', 'Recognized logical OR', '||', 'OPERATOR', startLine, startCol);
        } else {
          this.recordTransition(
            'q6_pipe',
            'qERR',
            this.peek(),
            'Invalid single | operator',
            '|',
            'LEXICAL_ERROR',
            startLine,
            startCol,
            true
          );
          this.addError(
            'LEX001',
            "Unexpected character '|'. CYRA uses '||' for logical OR.",
            startLine,
            startCol,
            '|',
            "Use '||' for logical OR."
          );
        }
        continue;
      }

      // 8. Two-character & single-character operators (longest match)
      const twoChar = ch + this.peek(1);
      if (OPERATOR_CATEGORIES[twoChar]) {
        this.advance();
        this.advance();
        this.traversedStates.add('q6');
        this.traversedEdges.add('q0->q6');
        this.traversedEdges.add('q6->q6');
        this.addToken('OPERATOR', twoChar, startLine, startCol, startOffset, this.pos, 'q6');
        this.recordTransition(
          'q6',
          'q6',
          twoChar,
          `Longest-match ${OPERATOR_CATEGORIES[twoChar]} operator`,
          twoChar,
          'OPERATOR',
          startLine,
          startCol
        );
        continue;
      }

      if (OPERATOR_CATEGORIES[ch]) {
        this.advance();
        this.traversedStates.add('q6');
        this.traversedEdges.add('q0->q6');
        this.addToken('OPERATOR', ch, startLine, startCol, startOffset, this.pos, 'q6');
        this.recordTransition(
          'q0',
          'q6',
          ch,
          `Recognized ${OPERATOR_CATEGORIES[ch]} operator`,
          ch,
          'OPERATOR',
          startLine,
          startCol
        );
        continue;
      }

      // 9. Delimiters (q0 -> q7)
      if (DELIMITERS.has(ch)) {
        this.advance();
        this.traversedStates.add('q7');
        this.traversedEdges.add('q0->q7');
        this.addToken('DELIMITER', ch, startLine, startCol, startOffset, this.pos, 'q7');
        this.recordTransition('q0', 'q7', ch, 'Recognized DELIMITER', ch, 'DELIMITER', startLine, startCol);
        continue;
      }

      // 10. Invalid character (q0 -> qERR)
      this.advance();
      this.recordTransition(
        'q0',
        'qERR',
        ch,
        `Unrecognized character '${ch}'`,
        ch,
        'LEXICAL_ERROR',
        startLine,
        startCol,
        true
      );
      this.addError(
        'LEX001',
        `Invalid character '${ch}' at line ${startLine}, column ${startCol}.`,
        startLine,
        startCol,
        ch,
        `Remove or replace unrecognized symbol '${ch}'.`
      );
    }

    const durationMs = Number((performance.now() - startTime).toFixed(3));
    const summary = this.computeSummary();

    return {
      tokens: this.tokens,
      errors: this.errors,
      summary,
      dfaTrace: this.dfaTrace,
      traversedStates: this.traversedStates,
      traversedEdges: this.traversedEdges,
      errorStates: this.errorStates,
      durationMs,
    };
  }

  private computeSummary(): LexerSummary {
    let keywords = 0;
    let dataTypes = 0;
    let identifiers = 0;
    let operators = 0;
    let delimiters = 0;
    let integerLiterals = 0;
    let decimalLiterals = 0;
    let stringLiterals = 0;
    let charLiterals = 0;
    let booleanLiterals = 0;

    for (const t of this.tokens) {
      switch (t.type) {
        case 'KEYWORD':
          keywords++;
          break;
        case 'DATA_TYPE':
          dataTypes++;
          break;
        case 'IDENTIFIER':
          identifiers++;
          break;
        case 'OPERATOR':
          operators++;
          break;
        case 'DELIMITER':
          delimiters++;
          break;
        case 'INTEGER':
          integerLiterals++;
          break;
        case 'DECIMAL':
          decimalLiterals++;
          break;
        case 'STRING':
          stringLiterals++;
          break;
        case 'CHAR':
          charLiterals++;
          break;
        case 'BOOLEAN':
          booleanLiterals++;
          break;
      }
    }

    return {
      totalTokens: this.tokens.length,
      reservedWords: keywords + dataTypes,
      keywords,
      dataTypes,
      identifiers,
      operators,
      delimiters,
      integerLiterals,
      decimalLiterals,
      stringLiterals,
      charLiterals,
      booleanLiterals,
      commentsSkipped: this.commentsSkipped,
      lexicalErrors: this.errors.length,
    };
  }
}
