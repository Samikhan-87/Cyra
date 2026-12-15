import type {
  BlockNode,
  ExpressionNode,
  FuncDeclNode,
  ProgramNode,
  StatementNode,
} from '../parser/AST';

export interface ExecutionResult {
  output: string[];
  runtimeError: string | null;
  stepsExecuted: number;
  durationMs: number;
}

class ReturnSignal {
  value: unknown;
  constructor(value: unknown) {
    this.value = value;
  }
}

export class CyraInterpreter {
  private output: string[] = [];
  private functions = new Map<string, FuncDeclNode>();
  private scopes: Map<string, unknown>[] = [new Map()];
  private steps = 0;
  private readonly maxSteps = 2500;

  private tick(): void {
    this.steps++;
    if (this.steps > this.maxSteps) {
      throw new Error(`Execution limit exceeded (${this.maxSteps} steps). Possible infinite loop.`);
    }
  }

  private pushScope(): void {
    this.scopes.push(new Map());
  }

  private popScope(): void {
    if (this.scopes.length > 1) this.scopes.pop();
  }

  private setVar(name: string, val: unknown): void {
    this.scopes[this.scopes.length - 1].set(name, val);
  }

  private updateVar(name: string, val: unknown): void {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(name)) {
        this.scopes[i].set(name, val);
        return;
      }
    }
    this.scopes[this.scopes.length - 1].set(name, val);
  }

  private getVar(name: string): unknown {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(name)) {
        return this.scopes[i].get(name);
      }
    }
    return undefined;
  }

  public execute(ast: ProgramNode): ExecutionResult {
    const startTime = performance.now();
    try {
      for (const mod of ast.modules) {
        for (const stmt of mod.body) {
          this.execStatement(stmt);
        }
      }
      return {
        output: this.output,
        runtimeError: null,
        stepsExecuted: this.steps,
        durationMs: Number((performance.now() - startTime).toFixed(3)),
      };
    } catch (err) {
      return {
        output: this.output,
        runtimeError: err instanceof Error ? err.message : String(err),
        stepsExecuted: this.steps,
        durationMs: Number((performance.now() - startTime).toFixed(3)),
      };
    }
  }

  private execBlock(block: BlockNode): void {
    this.pushScope();
    try {
      for (const s of block.statements) {
        this.execStatement(s);
      }
    } finally {
      this.popScope();
    }
  }

  private execStatement(stmt: StatementNode): void {
    this.tick();
    switch (stmt.kind) {
      case 'VariableDeclaration': {
        const val = stmt.initializer ? this.evalExpr(stmt.initializer) : null;
        this.setVar(stmt.name, val);
        break;
      }
      case 'FunctionDeclaration': {
        this.functions.set(stmt.name, stmt);
        break;
      }
      case 'Block': {
        this.execBlock(stmt);
        break;
      }
      case 'GuardStatement': {
        if (Boolean(this.evalExpr(stmt.condition))) {
          this.execBlock(stmt.guardBlock);
        } else if (stmt.fallbackBlock) {
          this.execBlock(stmt.fallbackBlock);
        }
        break;
      }
      case 'WhileStatement': {
        while (Boolean(this.evalExpr(stmt.condition))) {
          this.tick();
          this.execBlock(stmt.body);
        }
        break;
      }
      case 'ForStatement': {
        this.pushScope();
        try {
          if (stmt.initializer) {
            if (stmt.initializer.kind === 'VariableDeclaration') {
              this.execStatement(stmt.initializer);
            } else {
              this.evalExpr(stmt.initializer);
            }
          }
          while (!stmt.condition || Boolean(this.evalExpr(stmt.condition))) {
            this.tick();
            this.execBlock(stmt.body);
            if (stmt.update) {
              this.evalExpr(stmt.update);
            }
          }
        } finally {
          this.popScope();
        }
        break;
      }
      case 'ExpressionStatement': {
        this.evalExpr(stmt.expression);
        break;
      }
    }
  }

  private evalExpr(expr: ExpressionNode): unknown {
    this.tick();
    switch (expr.kind) {
      case 'Literal':
        return expr.value;
      case 'Identifier':
        return this.getVar(expr.name);
      case 'GroupingExpression':
        return this.evalExpr(expr.expression);
      case 'UnaryExpression': {
        const v = this.evalExpr(expr.operand);
        if (expr.operator === '!') return !v;
        if (expr.operator === '-') return -Number(v);
        return +Number(v);
      }
      case 'UpdateExpression': {
        const cur = Number(this.getVar(expr.operand.name) ?? 0);
        const next = expr.operator === '++' ? cur + 1 : cur - 1;
        this.updateVar(expr.operand.name, next);
        return expr.prefix ? next : cur;
      }
      case 'AssignmentExpression': {
        const rhs = this.evalExpr(expr.value);
        if (expr.operator === '=') {
          this.updateVar(expr.target, rhs);
          return rhs;
        }
        const cur = Number(this.getVar(expr.target) ?? 0);
        const rNum = Number(rhs);
        let next = cur;
        if (expr.operator === '+=') next = cur + rNum;
        if (expr.operator === '-=') next = cur - rNum;
        if (expr.operator === '*=') next = cur * rNum;
        if (expr.operator === '/=') next = cur / rNum;
        this.updateVar(expr.target, next);
        return next;
      }
      case 'BinaryExpression': {
        const l = this.evalExpr(expr.left);
        const r = this.evalExpr(expr.right);
        switch (expr.operator) {
          case '+':
            return typeof l === 'string' || typeof r === 'string'
              ? `${String(l)}${String(r)}`
              : Number(l) + Number(r);
          case '-':
            return Number(l) - Number(r);
          case '*':
            return Number(l) * Number(r);
          case '/':
            return Number(l) / Number(r);
          case '%':
            return Number(l) % Number(r);
          case '==':
            return l === r;
          case '!=':
            return l !== r;
          case '<':
            return Number(l) < Number(r);
          case '<=':
            return Number(l) <= Number(r);
          case '>':
            return Number(l) > Number(r);
          case '>=':
            return Number(l) >= Number(r);
          case '&&':
            return Boolean(l) && Boolean(r);
          case '||':
            return Boolean(l) || Boolean(r);
        }
        return null;
      }
      case 'CallExpression': {
        const args = expr.args.map((a) => this.evalExpr(a));
        if (expr.callee === 'emit') {
          this.output.push(args.map((a) => String(a)).join(' '));
          return null;
        }
        if (expr.callee === 'give') {
          throw new ReturnSignal(args[0]);
        }
        if (expr.callee === 'length') {
          return String(args[0] ?? '').length;
        }
        if (expr.callee === 'toText') {
          return String(args[0] ?? '');
        }
        if (expr.callee === 'ask') {
          return '<input>';
        }
        const fn = this.functions.get(expr.callee);
        if (!fn) return null;
        this.pushScope();
        try {
          fn.params.forEach((p, idx) => {
            this.setVar(p.name, args[idx]);
          });
          this.execBlock(fn.body);
          return null;
        } catch (sig) {
          if (sig instanceof ReturnSignal) {
            return sig.value;
          }
          throw sig;
        } finally {
          this.popScope();
        }
      }
    }
  }
}
