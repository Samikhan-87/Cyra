import type { TACInstruction } from '../intermediate/IRGenerator';

export interface TargetInstruction {
  index: number;
  opcode: string;
  operands: string;
  text: string;
  comment?: string;
}

export interface TargetCodeResult {
  instructions: TargetInstruction[];
  registerCount: number;
  durationMs: number;
}

export class TargetCodeGenerator {
  private instructions: TargetInstruction[] = [];
  private regMap = new Map<string, string>();
  private regCounter = 0;

  private getReg(name: string): string {
    if (this.regMap.has(name)) return this.regMap.get(name)!;
    this.regCounter = (this.regCounter % 8) + 1;
    const reg = `R${this.regCounter}`;
    this.regMap.set(name, reg);
    return reg;
  }

  private emit(opcode: string, operands: string, comment?: string): void {
    const text = operands ? `${opcode.padEnd(7)} ${operands}` : opcode;
    this.instructions.push({
      index: this.instructions.length + 1,
      opcode,
      operands,
      text,
      comment,
    });
  }

  private isLiteral(val?: string): boolean {
    if (!val) return false;
    return (
      /^-?\d+(\.\d+)?$/.test(val) ||
      val === 'allow' ||
      val === 'deny' ||
      val.startsWith('"') ||
      val.startsWith("'")
    );
  }

  private mapBinaryOp(op: string): string {
    switch (op) {
      case 'boost':
        return 'ADD';
      case 'drain':
        return 'SUB';
      case 'amp':
        return 'MUL';
      case 'split':
        return 'DIV';
      case 'rem':
        return 'MOD';
      case 'match':
        return 'CMPEQ';
      case 'mismatch':
        return 'CMPNE';
      case 'under':
        return 'CMPLT';
      case 'atmost':
        return 'CMPLE';
      case 'over':
        return 'CMPGT';
      case 'atleast':
        return 'CMPGE';
      case 'and':
        return 'AND';
      case 'or':
        return 'OR';
      default:
        return 'OP';
    }
  }

  public generate(tac: TACInstruction[]): TargetCodeResult {
    const startTime = performance.now();

    for (const inst of tac) {
      switch (inst.op) {
        case 'LABEL':
          this.emit(`${inst.result}:`, '', 'Label');
          break;

        case 'FUNC_BEGIN':
          this.emit(`FUNC_${inst.result}:`, '', 'Function entry');
          break;

        case 'FUNC_END':
          this.emit('RET', '', `End ${inst.result}`);
          break;

        case 'ASSIGN': {
          if (inst.result && inst.arg1) {
            const reg = this.getReg(inst.result);
            if (this.isLiteral(inst.arg1)) {
              this.emit('LOAD', `${reg}, ${inst.arg1}`, inst.text);
            } else {
              const srcReg = this.getReg(inst.arg1);
              this.emit('MOV', `${reg}, ${srcReg}`, inst.text);
            }
            if (!/^t\d+$/.test(inst.result)) {
              this.emit('STORE', `${inst.result}, ${reg}`);
            }
          }
          break;
        }

        case 'BINARY': {
          if (inst.result && inst.arg1 && inst.arg2 && inst.operator) {
            const r1 = this.getReg(`__lhs_${inst.index}`);
            const r2 = this.getReg(`__rhs_${inst.index}`);
            const rDest = this.getReg(inst.result);

            this.emit(this.isLiteral(inst.arg1) ? 'LOAD' : 'MOV', `${r1}, ${this.isLiteral(inst.arg1) ? inst.arg1 : this.getReg(inst.arg1)}`);
            this.emit(this.isLiteral(inst.arg2) ? 'LOAD' : 'MOV', `${r2}, ${this.isLiteral(inst.arg2) ? inst.arg2 : this.getReg(inst.arg2)}`);
            this.emit(this.mapBinaryOp(inst.operator), `${rDest}, ${r1}, ${r2}`, inst.text);
          }
          break;
        }

        case 'UNARY': {
          if (inst.result && inst.arg1 && inst.operator) {
            const rDest = this.getReg(inst.result);
            const rSrc = this.isLiteral(inst.arg1) ? inst.arg1 : this.getReg(inst.arg1);
            this.emit(inst.operator === 'invert' ? 'NOT' : 'NEG', `${rDest}, ${rSrc}`, inst.text);
          }
          break;
        }

        case 'PARAM': {
          if (inst.arg1) {
            const val = this.isLiteral(inst.arg1) ? inst.arg1 : this.getReg(inst.arg1);
            this.emit('PUSH', val, inst.text);
          }
          break;
        }

        case 'CALL': {
          if (inst.arg1 === 'emit') {
            this.emit('PRINT', 'POP()', 'Built-in output');
          } else {
            this.emit('CALL', `${inst.arg1}, ${inst.arg2 ?? '0'}`, inst.text);
            if (inst.result) {
              this.emit('MOV', `${this.getReg(inst.result)}, R0`);
            }
          }
          break;
        }

        case 'RETURN': {
          if (inst.arg1) {
            const val = this.isLiteral(inst.arg1) ? inst.arg1 : this.getReg(inst.arg1);
            this.emit('MOV', `R0, ${val}`, 'Return value');
          }
          this.emit('RET', '');
          break;
        }

        case 'IF_FALSE': {
          if (inst.arg1 && inst.result) {
            const condReg = this.getReg(inst.arg1);
            this.emit('JZ', `${condReg}, ${inst.result}`, inst.text);
          }
          break;
        }

        case 'GOTO': {
          if (inst.result) {
            this.emit('JMP', inst.result, inst.text);
          }
          break;
        }
      }
    }

    this.emit('HALT', '', 'Program termination');

    return {
      instructions: this.instructions,
      registerCount: Math.min(8, this.regMap.size),
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }
}
