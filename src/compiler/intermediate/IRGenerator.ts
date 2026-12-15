import type {
  BlockNode,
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

export type TACOp =
  | 'ASSIGN'
  | 'BINARY'
  | 'UNARY'
  | 'LABEL'
  | 'GOTO'
  | 'IF_FALSE'
  | 'PARAM'
  | 'CALL'
  | 'RETURN'
  | 'FUNC_BEGIN'
  | 'FUNC_END';

export interface TACInstruction {
  index: number;
  op: TACOp;
  result?: string;
  arg1?: string;
  operator?: string;
  arg2?: string;
  text: string;
}

export interface IRResult {
  instructions: TACInstruction[];
  tempCount: number;
  labelCount: number;
  durationMs: number;
}

export class IRGenerator {
  private instructions: TACInstruction[] = [];
  private tempCounter = 0;
  private labelCounter = 0;

  private newTemp(): string {
    this.tempCounter++;
    return `t${this.tempCounter}`;
  }

  private newLabel(): string {
    this.labelCounter++;
    return `L${this.labelCounter}`;
  }

  private emit(inst: Omit<TACInstruction, 'index'>): void {
    this.instructions.push({
      index: this.instructions.length + 1,
      ...inst,
    });
  }

  public generate(ast: ProgramNode): IRResult {
    const startTime = performance.now();

    for (const mod of ast.modules) {
      this.genModule(mod);
    }

    return {
      instructions: this.instructions,
      tempCount: this.tempCounter,
      labelCount: this.labelCounter,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  private genModule(mod: ModuleNode): void {
    this.emit({
      op: 'LABEL',
      result: `MODULE_${mod.name}`,
      text: `MODULE_${mod.name}:`,
    });

    for (const stmt of mod.body) {
      this.genStatement(stmt);
    }
  }

  private genStatement(stmt: StatementNode): void {
    switch (stmt.kind) {
      case 'VariableDeclaration':
        this.genVarDecl(stmt);
        break;
      case 'FunctionDeclaration':
        this.genFuncDecl(stmt);
        break;
      case 'GuardStatement':
        this.genGuardStmt(stmt);
        break;
      case 'WhileStatement':
        this.genWhileStmt(stmt);
        break;
      case 'ForStatement':
        this.genForStmt(stmt);
        break;
      case 'Block':
        this.genBlock(stmt);
        break;
      case 'ExpressionStatement':
        this.genExpr(stmt.expression);
        break;
    }
  }

  private genBlock(block: BlockNode): void {
    for (const s of block.statements) {
      this.genStatement(s);
    }
  }

  private genVarDecl(decl: VarDeclNode): void {
    if (decl.initializer) {
      const val = this.genExpr(decl.initializer);
      this.emit({
        op: 'ASSIGN',
        result: decl.name,
        arg1: val,
        text: `${decl.name} = ${val}`,
      });
    }
  }

  private genFuncDecl(fn: FuncDeclNode): void {
    this.emit({
      op: 'FUNC_BEGIN',
      result: fn.name,
      text: `FUNC_BEGIN ${fn.name}(${fn.params.map((p) => p.name).join(', ')})`,
    });
    this.genBlock(fn.body);
    this.emit({
      op: 'FUNC_END',
      result: fn.name,
      text: `FUNC_END ${fn.name}`,
    });
  }

  private genGuardStmt(stmt: GuardStmtNode): void {
    const cond = this.genExpr(stmt.condition);
    const elseLabel = this.newLabel();
    const endLabel = this.newLabel();

    this.emit({
      op: 'IF_FALSE',
      arg1: cond,
      result: elseLabel,
      text: `IF_FALSE ${cond} GOTO ${elseLabel}`,
    });

    this.genBlock(stmt.guardBlock);

    if (stmt.fallbackBlock) {
      this.emit({
        op: 'GOTO',
        result: endLabel,
        text: `GOTO ${endLabel}`,
      });
      this.emit({
        op: 'LABEL',
        result: elseLabel,
        text: `${elseLabel}:`,
      });
      this.genBlock(stmt.fallbackBlock);
      this.emit({
        op: 'LABEL',
        result: endLabel,
        text: `${endLabel}:`,
      });
    } else {
      this.emit({
        op: 'LABEL',
        result: elseLabel,
        text: `${elseLabel}:`,
      });
    }
  }

  private genWhileStmt(stmt: WhileStmtNode): void {
    const startLabel = this.newLabel();
    const endLabel = this.newLabel();

    this.emit({
      op: 'LABEL',
      result: startLabel,
      text: `${startLabel}:`,
    });
    const cond = this.genExpr(stmt.condition);
    this.emit({
      op: 'IF_FALSE',
      arg1: cond,
      result: endLabel,
      text: `IF_FALSE ${cond} GOTO ${endLabel}`,
    });
    this.genBlock(stmt.body);
    this.emit({
      op: 'GOTO',
      result: startLabel,
      text: `GOTO ${startLabel}`,
    });
    this.emit({
      op: 'LABEL',
      result: endLabel,
      text: `${endLabel}:`,
    });
  }

  private genForStmt(stmt: ForStmtNode): void {
    if (stmt.initializer) {
      if (stmt.initializer.kind === 'VariableDeclaration') {
        this.genVarDecl(stmt.initializer);
      } else {
        this.genExpr(stmt.initializer);
      }
    }

    const startLabel = this.newLabel();
    const endLabel = this.newLabel();

    this.emit({
      op: 'LABEL',
      result: startLabel,
      text: `${startLabel}:`,
    });

    if (stmt.condition) {
      const cond = this.genExpr(stmt.condition);
      this.emit({
        op: 'IF_FALSE',
        arg1: cond,
        result: endLabel,
        text: `IF_FALSE ${cond} GOTO ${endLabel}`,
      });
    }

    this.genBlock(stmt.body);

    if (stmt.update) {
      this.genExpr(stmt.update);
    }

    this.emit({
      op: 'GOTO',
      result: startLabel,
      text: `GOTO ${startLabel}`,
    });
    this.emit({
      op: 'LABEL',
      result: endLabel,
      text: `${endLabel}:`,
    });
  }

  private genExpr(expr: ExpressionNode): string {
    switch (expr.kind) {
      case 'Literal':
        return expr.raw;

      case 'Identifier':
        return expr.name;

      case 'GroupingExpression':
        return this.genExpr(expr.expression);

      case 'UnaryExpression': {
        const operand = this.genExpr(expr.operand);
        const temp = this.newTemp();
        this.emit({
          op: 'UNARY',
          result: temp,
          operator: expr.operator,
          arg1: operand,
          text: `${temp} = ${expr.operator}${operand}`,
        });
        return temp;
      }

      case 'UpdateExpression': {
        const op = expr.operator === '++' ? '+' : '-';
        const temp = this.newTemp();
        this.emit({
          op: 'BINARY',
          result: temp,
          arg1: expr.operand.name,
          operator: op,
          arg2: '1',
          text: `${temp} = ${expr.operand.name} ${op} 1`,
        });
        this.emit({
          op: 'ASSIGN',
          result: expr.operand.name,
          arg1: temp,
          text: `${expr.operand.name} = ${temp}`,
        });
        return expr.operand.name;
      }

      case 'AssignmentExpression': {
        const rhs = this.genExpr(expr.value);
        if (expr.operator === '=') {
          this.emit({
            op: 'ASSIGN',
            result: expr.target,
            arg1: rhs,
            text: `${expr.target} = ${rhs}`,
          });
        } else {
          const binOp = expr.operator[0];
          const temp = this.newTemp();
          this.emit({
            op: 'BINARY',
            result: temp,
            arg1: expr.target,
            operator: binOp,
            arg2: rhs,
            text: `${temp} = ${expr.target} ${binOp} ${rhs}`,
          });
          this.emit({
            op: 'ASSIGN',
            result: expr.target,
            arg1: temp,
            text: `${expr.target} = ${temp}`,
          });
        }
        return expr.target;
      }

      case 'BinaryExpression': {
        const left = this.genExpr(expr.left);
        const right = this.genExpr(expr.right);
        const temp = this.newTemp();
        this.emit({
          op: 'BINARY',
          result: temp,
          arg1: left,
          operator: expr.operator,
          arg2: right,
          text: `${temp} = ${left} ${expr.operator} ${right}`,
        });
        return temp;
      }

      case 'CallExpression': {
        if (expr.callee === 'give') {
          const retVal = expr.args[0] ? this.genExpr(expr.args[0]) : '';
          this.emit({
            op: 'RETURN',
            arg1: retVal,
            text: `RETURN ${retVal}`,
          });
          return retVal;
        }

        const argVals = expr.args.map((a) => this.genExpr(a));
        for (const a of argVals) {
          this.emit({
            op: 'PARAM',
            arg1: a,
            text: `PARAM ${a}`,
          });
        }

        const temp = this.newTemp();
        this.emit({
          op: 'CALL',
          result: temp,
          arg1: expr.callee,
          arg2: String(argVals.length),
          text: `${temp} = CALL ${expr.callee}, ${argVals.length}`,
        });
        return temp;
      }
    }
  }
}
