import type { Diagnostic } from '../diagnostics/Diagnostic';
import type {
  BlockNode,
  CyraType,
  ExpressionNode,
  ForStmtNode,
  FuncDeclNode,
  GuardStmtNode,
  ModuleNode,
  ProgramNode,
  StatementNode,
  VarDeclNode,
  WhileStmtNode,
} from '../parser/AST';
import { SymbolTable, type SymbolEntry } from '../symbols/SymbolTable';
import { ScopeManager } from './ScopeManager';

export interface SemanticResult {
  symbolTable: SymbolEntry[];
  errors: Diagnostic[];
  warnings: Diagnostic[];
  checksPerformed: number;
  durationMs: number;
}

export class SemanticAnalyzer {
  private symbolTable = new SymbolTable();
  private scopes = new ScopeManager();
  private errors: Diagnostic[] = [];
  private warnings: Diagnostic[] = [];
  private errorCounter = 0;
  private warningCounter = 0;
  private checksPerformed = 0;
  private currentFunctionReturnType: CyraType | null = null;

  constructor() {
    this.registerBuiltins();
  }

  private registerBuiltins(): void {
    const builtins: { name: string; returnType: CyraType; params: { name: string; dataType: CyraType }[] }[] = [
      { name: 'emit', returnType: 'void', params: [{ name: 'value', dataType: 'unknown' }] },
      { name: 'ask', returnType: 'text', params: [] },
      { name: 'relay', returnType: 'void', params: [{ name: 'value', dataType: 'unknown' }] },
      { name: 'span', returnType: 'num', params: [{ name: 'str', dataType: 'text' }] },
      { name: 'encode', returnType: 'text', params: [{ name: 'value', dataType: 'unknown' }] },
    ];

    for (const b of builtins) {
      const entry = this.symbolTable.add({
        name: b.name,
        kind: 'builtin',
        dataType: b.returnType,
        scope: 'global',
        scopeLevel: 0,
        initialValue: '<built-in>',
        line: 0,
        column: 0,
        params: b.params,
      });
      this.scopes.declare(b.name, entry);
    }
  }

  private addError(
    code: string,
    message: string,
    line: number,
    column: number,
    lexeme?: string,
    suggestion?: string
  ): void {
    this.errorCounter++;
    this.errors.push({
      id: `SEM-${this.errorCounter}`,
      phase: 'semantic',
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

  private addWarning(
    code: string,
    message: string,
    line: number,
    column: number,
    lexeme?: string,
    suggestion?: string
  ): void {
    this.warningCounter++;
    this.warnings.push({
      id: `WRN-${this.warningCounter}`,
      phase: 'semantic',
      severity: 'warning',
      code,
      message,
      line,
      column,
      lexeme,
      suggestion,
    });
  }

  public analyze(ast: ProgramNode): SemanticResult {
    const startTime = performance.now();

    for (const mod of ast.modules) {
      this.visitModule(mod);
    }

    return {
      symbolTable: this.symbolTable.getUserSymbols(),
      errors: this.errors,
      warnings: this.warnings,
      checksPerformed: this.checksPerformed,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  private visitModule(mod: ModuleNode): void {
    const modEntry = this.symbolTable.add({
      name: mod.name,
      kind: 'module',
      dataType: 'void',
      scope: 'global',
      scopeLevel: 0,
      initialValue: '-',
      line: mod.loc.line,
      column: mod.loc.column,
    });
    if (!this.scopes.declare(mod.name, modEntry)) {
      this.addError('SEM001', `Duplicate module declaration '${mod.name}'.`, mod.loc.line, mod.loc.column, mod.name);
    }

    this.scopes.pushScope(`module:${mod.name}`);
    for (const stmt of mod.body) {
      this.visitStatement(stmt);
    }
    this.scopes.popScope();
  }

  private visitStatement(stmt: StatementNode): void {
    switch (stmt.kind) {
      case 'VariableDeclaration':
        this.visitVarDecl(stmt);
        break;
      case 'FunctionDeclaration':
        this.visitFuncDecl(stmt);
        break;
      case 'GuardStatement':
        this.visitGuardStmt(stmt);
        break;
      case 'WhileStatement':
        this.visitWhileStmt(stmt);
        break;
      case 'ForStatement':
        this.visitForStmt(stmt);
        break;
      case 'Block':
        this.visitBlock(stmt, `block:${stmt.loc.line}`);
        break;
      case 'ExpressionStatement':
        this.visitExpression(stmt.expression);
        break;
    }
  }

  private formatInitializer(expr: ExpressionNode | null): string {
    if (!expr) return '<uninitialized>';
    switch (expr.kind) {
      case 'Literal':
        return expr.raw;
      case 'Identifier':
        return expr.name;
      case 'BinaryExpression':
        return `${this.formatInitializer(expr.left)} ${expr.operator} ${this.formatInitializer(expr.right)}`;
      case 'UnaryExpression':
        return `${expr.operator}${this.formatInitializer(expr.operand)}`;
      case 'CallExpression':
        return `${expr.callee}(...)`;
      default:
        return '<expr>';
    }
  }

  private isAssignable(target: CyraType, value: CyraType): boolean {
    if (target === 'unknown' || value === 'unknown') return true;
    if (target === value) return true;
    // Allow implicit widening num -> dec
    if (target === 'dec' && value === 'num') return true;
    return false;
  }

  private visitVarDecl(decl: VarDeclNode): void {
    this.checksPerformed++;
    const scope = this.scopes.currentScope();

    if (this.scopes.lookupCurrent(decl.name)) {
      this.addError(
        'SEM002',
        `Duplicate declaration of '${decl.name}' in scope '${scope.name}'.`,
        decl.loc.line,
        decl.loc.column,
        decl.name,
        `Rename '${decl.name}' or remove the duplicate 'define'.`
      );
      return;
    }

    let initType: CyraType | null = null;
    if (decl.initializer) {
      initType = this.visitExpression(decl.initializer);
      if (!this.isAssignable(decl.dataType, initType)) {
        this.addError(
          'SEM003',
          `Type mismatch: cannot assign '${initType}' to '${decl.dataType}' variable '${decl.name}'.`,
          decl.loc.line,
          decl.loc.column,
          decl.name,
          `Change variable type to '${initType}' or provide a '${decl.dataType}' value.`
        );
      }
    } else {
      this.addWarning(
        'WRN001',
        `Variable '${decl.name}' declared without an initial value.`,
        decl.loc.line,
        decl.loc.column,
        decl.name
      );
    }

    const entry = this.symbolTable.add({
      name: decl.name,
      kind: 'variable',
      dataType: decl.dataType,
      scope: scope.name,
      scopeLevel: scope.level,
      initialValue: this.formatInitializer(decl.initializer),
      line: decl.loc.line,
      column: decl.loc.column,
    });
    this.scopes.declare(decl.name, entry);
  }

  private visitFuncDecl(fn: FuncDeclNode): void {
    this.checksPerformed++;
    const scope = this.scopes.currentScope();

    if (this.scopes.lookupCurrent(fn.name)) {
      this.addError(
        'SEM002',
        `Duplicate function declaration '${fn.name}' in scope '${scope.name}'.`,
        fn.loc.line,
        fn.loc.column,
        fn.name
      );
      return;
    }

    const entry = this.symbolTable.add({
      name: fn.name,
      kind: 'function',
      dataType: fn.returnType,
      scope: scope.name,
      scopeLevel: scope.level,
      initialValue: `fn(${fn.params.map((p) => `${p.dataType} ${p.name}`).join(', ')}) -> ${fn.returnType}`,
      line: fn.loc.line,
      column: fn.loc.column,
      params: fn.params.map((p) => ({ name: p.name, dataType: p.dataType })),
    });
    this.scopes.declare(fn.name, entry);

    const prevReturn = this.currentFunctionReturnType;
    this.currentFunctionReturnType = fn.returnType;
    this.scopes.pushScope(`func:${fn.name}`);

    for (const param of fn.params) {
      const pEntry = this.symbolTable.add({
        name: param.name,
        kind: 'parameter',
        dataType: param.dataType,
        scope: `func:${fn.name}`,
        scopeLevel: this.scopes.currentScope().level,
        initialValue: '<param>',
        line: param.loc.line,
        column: param.loc.column,
      });
      if (!this.scopes.declare(param.name, pEntry)) {
        this.addError(
          'SEM002',
          `Duplicate parameter name '${param.name}' in function '${fn.name}'.`,
          param.loc.line,
          param.loc.column,
          param.name
        );
      }
    }

    for (const s of fn.body.statements) {
      this.visitStatement(s);
    }

    this.scopes.popScope();
    this.currentFunctionReturnType = prevReturn;
  }

  private visitBlock(block: BlockNode, scopeName: string): void {
    this.scopes.pushScope(scopeName);
    for (const s of block.statements) {
      this.visitStatement(s);
    }
    this.scopes.popScope();
  }

  private visitGuardStmt(stmt: GuardStmtNode): void {
    this.checksPerformed++;
    const condType = this.visitExpression(stmt.condition);
    if (condType !== 'bool' && condType !== 'unknown') {
      this.addError(
        'SEM004',
        `Guard condition must evaluate to 'bool', found '${condType}'.`,
        stmt.condition.loc.line,
        stmt.condition.loc.column
      );
    }
    this.visitBlock(stmt.guardBlock, `guard:${stmt.loc.line}`);
    if (stmt.fallbackBlock) {
      this.visitBlock(stmt.fallbackBlock, `fallback:${stmt.fallbackBlock.loc.line}`);
    }
  }

  private visitWhileStmt(stmt: WhileStmtNode): void {
    this.checksPerformed++;
    const condType = this.visitExpression(stmt.condition);
    if (condType !== 'bool' && condType !== 'unknown') {
      this.addError(
        'SEM004',
        `While loop condition must evaluate to 'bool', found '${condType}'.`,
        stmt.condition.loc.line,
        stmt.condition.loc.column
      );
    }
    this.visitBlock(stmt.body, `while:${stmt.loc.line}`);
  }

  private visitForStmt(stmt: ForStmtNode): void {
    this.checksPerformed++;
    this.scopes.pushScope(`for:${stmt.loc.line}`);
    if (stmt.initializer) {
      if (stmt.initializer.kind === 'VariableDeclaration') {
        this.visitVarDecl(stmt.initializer);
      } else {
        this.visitExpression(stmt.initializer);
      }
    }
    if (stmt.condition) {
      const condType = this.visitExpression(stmt.condition);
      if (condType !== 'bool' && condType !== 'unknown') {
        this.addError(
          'SEM004',
          `For loop condition must evaluate to 'bool', found '${condType}'.`,
          stmt.condition.loc.line,
          stmt.condition.loc.column
        );
      }
    }
    if (stmt.update) {
      this.visitExpression(stmt.update);
    }
    for (const s of stmt.body.statements) {
      this.visitStatement(s);
    }
    this.scopes.popScope();
  }

  private visitExpression(expr: ExpressionNode): CyraType {
    this.checksPerformed++;
    switch (expr.kind) {
      case 'Literal': {
        const t: CyraType = expr.valueType === 'char' ? 'text' : expr.valueType;
        expr.inferredType = t;
        return t;
      }

      case 'Identifier': {
        const sym = this.scopes.lookup(expr.name);
        if (!sym) {
          this.addError(
            'SEM005',
            `Undeclared identifier '${expr.name}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.name,
            `Declare '${expr.name}' using 'define <type> ${expr.name} = ...;' before using it.`
          );
          expr.inferredType = 'unknown';
          return 'unknown';
        }
        expr.inferredType = sym.dataType;
        return sym.dataType;
      }

      case 'GroupingExpression': {
        const inner = this.visitExpression(expr.expression);
        expr.inferredType = inner;
        return inner;
      }

      case 'UnaryExpression': {
        const opType = this.visitExpression(expr.operand);
        if (expr.operator === 'invert') {
          if (opType !== 'bool' && opType !== 'unknown') {
            this.addError(
              'SEM006',
              `Logical 'invert' operator requires 'bool' operand, found '${opType}'.`,
              expr.loc.line,
              expr.loc.column,
              expr.operator
            );
          }
          expr.inferredType = 'bool';
          return 'bool';
        }
        if (opType !== 'num' && opType !== 'dec' && opType !== 'unknown') {
          this.addError(
            'SEM006',
            `Unary '${expr.operator}' requires numeric operand, found '${opType}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.operator
          );
        }
        expr.inferredType = opType;
        return opType;
      }

      case 'UpdateExpression': {
        const sym = this.scopes.lookup(expr.operand.name);
        if (!sym) {
          this.addError(
            'SEM005',
            `Undeclared identifier '${expr.operand.name}' in '${expr.operator}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.operand.name
          );
          expr.inferredType = 'unknown';
          return 'unknown';
        }
        if (sym.dataType !== 'num' && sym.dataType !== 'dec') {
          this.addError(
            'SEM006',
            `Operator '${expr.operator}' cannot be applied to '${sym.dataType}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.operator
          );
        }
        expr.inferredType = sym.dataType;
        return sym.dataType;
      }

      case 'AssignmentExpression': {
        const sym = this.scopes.lookup(expr.target);
        const valType = this.visitExpression(expr.value);
        if (!sym) {
          this.addError(
            'SEM005',
            `Cannot assign to undeclared variable '${expr.target}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.target,
            `Declare '${expr.target}' first with 'define'.`
          );
          expr.inferredType = 'unknown';
          return 'unknown';
        }
        if (!this.isAssignable(sym.dataType, valType)) {
          this.addError(
            'SEM003',
            `Type mismatch: cannot assign '${valType}' to '${sym.dataType}' variable '${expr.target}'.`,
            expr.loc.line,
            expr.loc.column,
            expr.target
          );
        }
        expr.inferredType = sym.dataType;
        return sym.dataType;
      }

      case 'BinaryExpression': {
        const leftType = this.visitExpression(expr.left);
        const rightType = this.visitExpression(expr.right);
        const op = expr.operator;

        if (['and', 'or'].includes(op)) {
          if ((leftType !== 'bool' && leftType !== 'unknown') || (rightType !== 'bool' && rightType !== 'unknown')) {
            this.addError(
              'SEM006',
              `Logical operator '${op}' requires 'bool' operands, found '${leftType}' and '${rightType}'.`,
              expr.loc.line,
              expr.loc.column,
              op
            );
          }
          expr.inferredType = 'bool';
          return 'bool';
        }

        if (['match', 'mismatch', 'under', 'atmost', 'over', 'atleast'].includes(op)) {
          if (leftType !== 'unknown' && rightType !== 'unknown' && !this.isAssignable(leftType, rightType) && !this.isAssignable(rightType, leftType)) {
            this.addError(
              'SEM006',
              `Cannot compare '${leftType}' and '${rightType}' using '${op}'.`,
              expr.loc.line,
              expr.loc.column,
              op
            );
          }
          expr.inferredType = 'bool';
          return 'bool';
        }

        // Arithmetic: boost, drain, amp, split, rem
        if (op === 'boost' && (leftType === 'text' || rightType === 'text')) {
          expr.inferredType = 'text';
          return 'text';
        }

        const isNumeric = (t: CyraType) => t === 'num' || t === 'dec' || t === 'unknown';
        if (!isNumeric(leftType) || !isNumeric(rightType)) {
          this.addError(
            'SEM006',
            `Invalid arithmetic operation '${leftType} ${op} ${rightType}'.`,
            expr.loc.line,
            expr.loc.column,
            op
          );
          expr.inferredType = 'unknown';
          return 'unknown';
        }

        const resultType: CyraType = leftType === 'dec' || rightType === 'dec' ? 'dec' : 'num';
        expr.inferredType = resultType;
        return resultType;
      }

      case 'CallExpression': {
        const argTypes = expr.args.map((a) => this.visitExpression(a));

        // Built-in relay() validation (C++ return equivalent)
        if (expr.callee === 'relay') {
          if (this.currentFunctionReturnType === null) {
            this.addError(
              'SEM007',
              "'relay()' can only be used inside a user-defined function.",
              expr.loc.line,
              expr.loc.column,
              'relay'
            );
          } else if (expr.args.length !== 1) {
            this.addError(
              'SEM008',
              `'relay()' expects 1 return value, got ${expr.args.length}.`,
              expr.loc.line,
              expr.loc.column,
              'relay'
            );
          } else if (!this.isAssignable(this.currentFunctionReturnType, argTypes[0])) {
            this.addError(
              'SEM003',
              `Return type mismatch: function expects '${this.currentFunctionReturnType}', but 'relay()' returned '${argTypes[0]}'.`,
              expr.loc.line,
              expr.loc.column,
              'relay'
            );
          }
          expr.inferredType = 'void';
          return 'void';
        }

        const fnSym = this.scopes.lookup(expr.callee);
        if (!fnSym || (fnSym.kind !== 'function' && fnSym.kind !== 'builtin')) {
          this.addError(
            'SEM009',
            `Undefined function call '${expr.callee}()'.`,
            expr.loc.line,
            expr.loc.column,
            expr.callee,
            `Define '${expr.callee}' using 'define <type> ${expr.callee}(...) { ... }'.`
          );
          expr.inferredType = 'unknown';
          return 'unknown';
        }

        const expectedParams = fnSym.params ?? [];
        if (expr.args.length !== expectedParams.length) {
          this.addError(
            'SEM008',
            `Function '${expr.callee}' expects ${expectedParams.length} argument(s), but got ${expr.args.length}.`,
            expr.loc.line,
            expr.loc.column,
            expr.callee
          );
        } else {
          for (let i = 0; i < expectedParams.length; i++) {
            const expected = expectedParams[i].dataType;
            const actual = argTypes[i];
            if (!this.isAssignable(expected, actual)) {
              this.addError(
                'SEM003',
                `Argument ${i + 1} of '${expr.callee}' expects '${expected}', got '${actual}'.`,
                expr.args[i].loc.line,
                expr.args[i].loc.column
              );
            }
          }
        }

        expr.inferredType = fnSym.dataType;
        return fnSym.dataType;
      }
    }
  }
}
