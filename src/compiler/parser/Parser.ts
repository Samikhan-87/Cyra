import type { Diagnostic } from '../diagnostics/Diagnostic';
import type { Token } from '../lexer/Token';
import { CYRA_BUILTIN_FUNCTIONS, type TokenType } from '../lexer/TokenTypes';
import type {
  BlockNode,
  CyraType,
  ExpressionNode,
  ForStmtNode,
  FuncDeclNode,
  GuardStmtNode,
  ModuleNode,
  ParameterNode,
  ProgramNode,
  StatementNode,
  VarDeclNode,
  WhileStmtNode,
} from './AST';

export interface ParserResult {
  ast: ProgramNode | null;
  errors: Diagnostic[];
  rulesApplied: string[];
  nodeCount: number;
  durationMs: number;
}

class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

const PRECEDENCE: Record<string, number> = {
  '=': 1,
  '+=': 1,
  '-=': 1,
  '*=': 1,
  '/=': 1,
  '||': 2,
  '&&': 3,
  '==': 4,
  '!=': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '+': 6,
  '-': 6,
  '*': 7,
  '/': 7,
  '%': 7,
};

export class Parser {
  private tokens: Token[];
  private pos = 0;
  private errors: Diagnostic[] = [];
  private rulesApplied = new Set<string>();
  private errorCounter = 0;
  private nodeCount = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private isAtEnd(): boolean {
    return this.pos >= this.tokens.length;
  }

  private peek(offset = 0): Token | null {
    const idx = this.pos + offset;
    return idx < this.tokens.length ? this.tokens[idx] : null;
  }

  private previous(): Token {
    return this.tokens[Math.max(0, this.pos - 1)] ?? {
      index: 0,
      type: 'EOF',
      lexeme: 'EOF',
      line: 1,
      column: 1,
      startOffset: 0,
      endOffset: 0,
    };
  }

  private lastLocation(): { line: number; column: number } {
    const cur = this.peek();
    if (cur) return { line: cur.line, column: cur.column };
    const prev = this.previous();
    return { line: prev.line, column: prev.column + prev.lexeme.length };
  }

  private advance(): Token {
    if (!this.isAtEnd()) {
      this.pos++;
    }
    return this.previous();
  }

  private check(type: TokenType, lexeme?: string): boolean {
    const tok = this.peek();
    if (!tok) return false;
    if (tok.type !== type) return false;
    if (lexeme !== undefined && tok.lexeme !== lexeme) return false;
    return true;
  }

  private match(type: TokenType, lexeme?: string): boolean {
    if (this.check(type, lexeme)) {
      this.advance();
      return true;
    }
    return false;
  }

  private consume(type: TokenType, expectedDesc: string, lexeme?: string): Token {
    if (this.check(type, lexeme)) {
      return this.advance();
    }
    const tok = this.peek();
    const loc = this.lastLocation();
    const actualDesc = tok ? `'${tok.lexeme}' (${tok.type})` : 'end of file';
    this.reportError(
      'SYN001',
      `Expected ${expectedDesc}, but found ${actualDesc}.`,
      loc.line,
      loc.column,
      tok?.lexeme,
      `Insert or fix ${expectedDesc}.`
    );
    throw new ParseError(`Expected ${expectedDesc}`);
  }

  private reportError(
    code: string,
    message: string,
    line: number,
    column: number,
    lexeme?: string,
    suggestion?: string
  ): void {
    this.errorCounter++;
    this.errors.push({
      id: `SYN-${this.errorCounter}`,
      phase: 'syntax',
      severity: 'error',
      code,
      message,
      line,
      column,
      endLine: line,
      endColumn: column + Math.max(1, lexeme?.length ?? 1),
      lexeme,
      suggestion,
    });
  }

  private synchronize(): void {
    while (!this.isAtEnd()) {
      if (this.previous().lexeme === ';') return;
      const tok = this.peek();
      if (!tok) return;
      if (
        tok.type === 'KEYWORD' &&
        ['module', 'define', 'guard', 'fallback', 'while', 'for'].includes(tok.lexeme)
      ) {
        return;
      }
      if (tok.lexeme === '}') return;
      this.advance();
    }
  }

  private countNode<T>(node: T): T {
    this.nodeCount++;
    return node;
  }

  public parse(): ParserResult {
    const startTime = performance.now();
    const modules: ModuleNode[] = [];

    if (this.tokens.length === 0) {
      this.reportError('SYN002', 'Empty program: expected at least one module declaration.', 1, 1);
      return {
        ast: null,
        errors: this.errors,
        rulesApplied: [],
        nodeCount: 0,
        durationMs: Number((performance.now() - startTime).toFixed(3)),
      };
    }

    this.rulesApplied.add('Program');
    while (!this.isAtEnd()) {
      try {
        modules.push(this.parseModule());
      } catch (err) {
        if (err instanceof ParseError) {
          this.synchronize();
        } else {
          throw err;
        }
      }
    }

    const ast: ProgramNode = this.countNode({
      kind: 'Program',
      modules,
      loc: modules[0]?.loc ?? { line: 1, column: 1 },
    });

    return {
      ast,
      errors: this.errors,
      rulesApplied: Array.from(this.rulesApplied),
      nodeCount: this.nodeCount,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  private parseModule(): ModuleNode {
    this.rulesApplied.add('ModuleDecl');
    const modTok = this.consume('KEYWORD', "'module' keyword", 'module');
    const nameTok = this.consume('IDENTIFIER', 'module identifier');
    this.consume('DELIMITER', "'{'", '{');

    const body: StatementNode[] = [];
    while (!this.isAtEnd() && !this.check('DELIMITER', '}')) {
      try {
        body.push(this.parseStatement());
      } catch (err) {
        if (err instanceof ParseError) {
          this.synchronize();
        } else {
          throw err;
        }
      }
    }

    this.consume('DELIMITER', "'}'", '}');
    return this.countNode({
      kind: 'Module',
      name: nameTok.lexeme,
      body,
      loc: { line: modTok.line, column: modTok.column },
    });
  }

  private parseStatement(): StatementNode {
    this.rulesApplied.add('Statement');
    const tok = this.peek();
    if (!tok) {
      throw new ParseError('Unexpected end of file');
    }

    if (tok.type === 'KEYWORD') {
      switch (tok.lexeme) {
        case 'define':
          return this.parseDeclaration();
        case 'guard':
          return this.parseGuardStatement();
        case 'while':
          return this.parseWhileStatement();
        case 'for':
          return this.parseForStatement();
        case 'fallback': {
          this.reportError(
            'SYN003',
            "'fallback' without a preceding 'guard' statement.",
            tok.line,
            tok.column,
            tok.lexeme,
            "Place 'fallback { ... }' immediately after a 'guard (...) { ... }' block."
          );
          this.advance();
          if (this.check('DELIMITER', '{')) {
            return this.parseBlock();
          }
          throw new ParseError('Orphan fallback');
        }
      }
    }

    if (this.check('DELIMITER', '{')) {
      return this.parseBlock();
    }

    this.rulesApplied.add('ExprStmt');
    const expr = this.parseExpression(0);
    this.consume('DELIMITER', "';'", ';');
    return this.countNode({
      kind: 'ExpressionStatement',
      expression: expr,
      loc: expr.loc,
    });
  }

  private parseDeclaration(): VarDeclNode | FuncDeclNode {
    const defTok = this.consume('KEYWORD', "'define'", 'define');
    this.rulesApplied.add('DataType');
    const typeTok = this.consume('DATA_TYPE', 'data type (num, dec, text, bool)');
    const nameTok = this.consume('IDENTIFIER', 'identifier name');
    const dataType = typeTok.lexeme as CyraType;

    // Function declaration: define <type> <name>(...) { ... }
    if (this.match('DELIMITER', '(')) {
      this.rulesApplied.add('FuncDecl');
      const params: ParameterNode[] = [];
      if (!this.check('DELIMITER', ')')) {
        this.rulesApplied.add('ParamList');
        do {
          const pType = this.consume('DATA_TYPE', 'parameter data type');
          const pName = this.consume('IDENTIFIER', 'parameter name');
          params.push({
            dataType: pType.lexeme as CyraType,
            name: pName.lexeme,
            loc: { line: pType.line, column: pType.column },
          });
        } while (this.match('DELIMITER', ','));
      }
      this.consume('DELIMITER', "')'", ')');
      const body = this.parseBlock();
      return this.countNode({
        kind: 'FunctionDeclaration',
        returnType: dataType,
        name: nameTok.lexeme,
        params,
        body,
        loc: { line: defTok.line, column: defTok.column },
      });
    }

    // Variable declaration: define <type> <name> (= expr)?;
    this.rulesApplied.add('VarDecl');
    let initializer: ExpressionNode | null = null;
    if (this.match('OPERATOR', '=')) {
      initializer = this.parseExpression(0);
    }
    this.consume('DELIMITER', "';'", ';');
    return this.countNode({
      kind: 'VariableDeclaration',
      dataType,
      name: nameTok.lexeme,
      initializer,
      loc: { line: defTok.line, column: defTok.column },
    });
  }

  private parseGuardStatement(): GuardStmtNode {
    this.rulesApplied.add('GuardStmt');
    const guardTok = this.consume('KEYWORD', "'guard'", 'guard');
    this.consume('DELIMITER', "'('", '(');
    const condition = this.parseExpression(0);
    this.consume('DELIMITER', "')'", ')');
    const guardBlock = this.parseBlock();

    let fallbackBlock: BlockNode | null = null;
    if (this.match('KEYWORD', 'fallback')) {
      fallbackBlock = this.parseBlock();
    }

    return this.countNode({
      kind: 'GuardStatement',
      condition,
      guardBlock,
      fallbackBlock,
      loc: { line: guardTok.line, column: guardTok.column },
    });
  }

  private parseWhileStatement(): WhileStmtNode {
    this.rulesApplied.add('WhileStmt');
    const whileTok = this.consume('KEYWORD', "'while'", 'while');
    this.consume('DELIMITER', "'('", '(');
    const condition = this.parseExpression(0);
    this.consume('DELIMITER', "')'", ')');
    const body = this.parseBlock();

    return this.countNode({
      kind: 'WhileStatement',
      condition,
      body,
      loc: { line: whileTok.line, column: whileTok.column },
    });
  }

  private parseForStatement(): ForStmtNode {
    this.rulesApplied.add('ForStmt');
    const forTok = this.consume('KEYWORD', "'for'", 'for');
    this.consume('DELIMITER', "'('", '(');

    let initializer: VarDeclNode | ExpressionNode | null = null;
    if (this.match('DELIMITER', ';')) {
      initializer = null;
    } else if (this.check('KEYWORD', 'define')) {
      const decl = this.parseDeclaration();
      if (decl.kind === 'FunctionDeclaration') {
        this.reportError(
          'SYN004',
          'Function declarations are not allowed inside a for-loop initializer.',
          decl.loc.line,
          decl.loc.column
        );
      } else {
        initializer = decl;
      }
    } else {
      initializer = this.parseExpression(0);
      this.consume('DELIMITER', "';'", ';');
    }

    let condition: ExpressionNode | null = null;
    if (!this.check('DELIMITER', ';')) {
      condition = this.parseExpression(0);
    }
    this.consume('DELIMITER', "';'", ';');

    let update: ExpressionNode | null = null;
    if (!this.check('DELIMITER', ')')) {
      update = this.parseExpression(0);
    }
    this.consume('DELIMITER', "')'", ')');

    const body = this.parseBlock();

    return this.countNode({
      kind: 'ForStatement',
      initializer,
      condition,
      update,
      body,
      loc: { line: forTok.line, column: forTok.column },
    });
  }

  private parseBlock(): BlockNode {
    this.rulesApplied.add('Block');
    const openTok = this.consume('DELIMITER', "'{'", '{');
    const statements: StatementNode[] = [];

    while (!this.isAtEnd() && !this.check('DELIMITER', '}')) {
      try {
        statements.push(this.parseStatement());
      } catch (err) {
        if (err instanceof ParseError) {
          this.synchronize();
        } else {
          throw err;
        }
      }
    }

    this.consume('DELIMITER', "'}'", '}');
    return this.countNode({
      kind: 'Block',
      statements,
      loc: { line: openTok.line, column: openTok.column },
    });
  }

  // Pratt Expression Parser
  private parseExpression(minPrecedence: number): ExpressionNode {
    this.rulesApplied.add('Expression');
    let left = this.parsePrefix();

    while (!this.isAtEnd()) {
      const tok = this.peek();
      if (!tok) break;

      // Postfix ++ / --
      if (tok.type === 'OPERATOR' && (tok.lexeme === '++' || tok.lexeme === '--')) {
        if (left.kind !== 'Identifier') {
          this.reportError(
            'SYN005',
            `Postfix '${tok.lexeme}' requires an identifier.`,
            tok.line,
            tok.column,
            tok.lexeme
          );
          this.advance();
          continue;
        }
        this.advance();
        left = this.countNode({
          kind: 'UpdateExpression',
          operator: tok.lexeme,
          operand: left,
          prefix: false,
          loc: left.loc,
        });
        continue;
      }

      if (tok.type !== 'OPERATOR') break;
      const prec = PRECEDENCE[tok.lexeme];
      if (prec === undefined || prec < minPrecedence) break;

      const opTok = this.advance();
      const isRightAssoc = ['=', '+=', '-=', '*=', '/='].includes(opTok.lexeme);
      const nextMinPrec = isRightAssoc ? prec : prec + 1;
      const right = this.parseExpression(nextMinPrec);

      if (isRightAssoc) {
        if (left.kind !== 'Identifier') {
          this.reportError(
            'SYN006',
            `Invalid assignment target on left side of '${opTok.lexeme}'.`,
            opTok.line,
            opTok.column,
            opTok.lexeme,
            'Left side of assignment must be a variable identifier.'
          );
        }
        left = this.countNode({
          kind: 'AssignmentExpression',
          operator: opTok.lexeme as '=' | '+=' | '-=' | '*=' | '/=',
          target: left.kind === 'Identifier' ? left.name : '<invalid>',
          value: right,
          loc: left.loc,
        });
      } else {
        left = this.countNode({
          kind: 'BinaryExpression',
          operator: opTok.lexeme,
          left,
          right,
          loc: left.loc,
        });
      }
    }

    return left;
  }

  private parsePrefix(): ExpressionNode {
    const tok = this.peek();
    if (!tok) {
      const loc = this.lastLocation();
      this.reportError('SYN007', 'Unexpected end of file while parsing expression.', loc.line, loc.column);
      throw new ParseError('Unexpected EOF');
    }

    // Unary operators: !, -, +, ++, --
    if (tok.type === 'OPERATOR' && ['!', '-', '+', '++', '--'].includes(tok.lexeme)) {
      this.advance();
      if (tok.lexeme === '++' || tok.lexeme === '--') {
        const operand = this.parsePrefix();
        if (operand.kind !== 'Identifier') {
          this.reportError(
            'SYN005',
            `Prefix '${tok.lexeme}' requires an identifier.`,
            tok.line,
            tok.column,
            tok.lexeme
          );
          return operand;
        }
        return this.countNode({
          kind: 'UpdateExpression',
          operator: tok.lexeme,
          operand,
          prefix: true,
          loc: { line: tok.line, column: tok.column },
        });
      }
      const operand = this.parseExpression(8);
      return this.countNode({
        kind: 'UnaryExpression',
        operator: tok.lexeme,
        operand,
        loc: { line: tok.line, column: tok.column },
      });
    }

    // Grouping ( expr )
    if (this.match('DELIMITER', '(')) {
      const expr = this.parseExpression(0);
      this.consume('DELIMITER', "')'", ')');
      return this.countNode({
        kind: 'GroupingExpression',
        expression: expr,
        loc: { line: tok.line, column: tok.column },
      });
    }

    // Literals
    if (tok.type === 'INTEGER') {
      this.advance();
      return this.countNode({
        kind: 'Literal',
        valueType: 'num',
        raw: tok.lexeme,
        value: parseInt(tok.lexeme, 10),
        loc: { line: tok.line, column: tok.column },
      });
    }

    if (tok.type === 'DECIMAL') {
      this.advance();
      return this.countNode({
        kind: 'Literal',
        valueType: 'dec',
        raw: tok.lexeme,
        value: parseFloat(tok.lexeme),
        loc: { line: tok.line, column: tok.column },
      });
    }

    if (tok.type === 'STRING') {
      this.advance();
      return this.countNode({
        kind: 'Literal',
        valueType: 'text',
        raw: tok.lexeme,
        value: tok.lexeme.slice(1, -1),
        loc: { line: tok.line, column: tok.column },
      });
    }

    if (tok.type === 'CHAR') {
      this.advance();
      return this.countNode({
        kind: 'Literal',
        valueType: 'char',
        raw: tok.lexeme,
        value: tok.lexeme.slice(1, -1),
        loc: { line: tok.line, column: tok.column },
      });
    }

    if (tok.type === 'BOOLEAN') {
      this.advance();
      return this.countNode({
        kind: 'Literal',
        valueType: 'bool',
        raw: tok.lexeme,
        value: tok.lexeme === 'true',
        loc: { line: tok.line, column: tok.column },
      });
    }

    // Identifier or CallExpression
    if (tok.type === 'IDENTIFIER') {
      this.advance();
      if (this.match('DELIMITER', '(')) {
        const args: ExpressionNode[] = [];
        if (!this.check('DELIMITER', ')')) {
          do {
            args.push(this.parseExpression(0));
          } while (this.match('DELIMITER', ','));
        }
        this.consume('DELIMITER', "')'", ')');
        return this.countNode({
          kind: 'CallExpression',
          callee: tok.lexeme,
          args,
          isBuiltin: CYRA_BUILTIN_FUNCTIONS.has(tok.lexeme),
          loc: { line: tok.line, column: tok.column },
        });
      }
      return this.countNode({
        kind: 'Identifier',
        name: tok.lexeme,
        loc: { line: tok.line, column: tok.column },
      });
    }

    this.reportError(
      'SYN008',
      `Unexpected token '${tok.lexeme}' (${tok.type}) in expression.`,
      tok.line,
      tok.column,
      tok.lexeme,
      'Check expression syntax or missing operand.'
    );
    throw new ParseError(`Unexpected token ${tok.lexeme}`);
  }
}
