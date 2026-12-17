import type { TACInstruction } from '../intermediate/IRGenerator';

export interface OptimizationLog {
  pass:
    | 'Constant Folding'
    | 'Constant Propagation'
    | 'Algebraic Simplification'
    | 'Common Subexpression Elimination'
    | 'Dead Code Elimination';
  before: string;
  after: string;
  reason: string;
}

export interface OptimizerResult {
  originalInstructions: TACInstruction[];
  optimizedInstructions: TACInstruction[];
  logs: OptimizationLog[];
  reductionPercent: number;
  durationMs: number;
}

function isNumericLiteral(val?: string): boolean {
  if (!val) return false;
  return /^-?\d+(\.\d+)?$/.test(val);
}

function evalBinaryConstant(a: number, op: string, b: number): string | null {
  switch (op) {
    case 'boost':
      return String(a + b);
    case 'drain':
      return String(a - b);
    case 'amp':
      return String(a * b);
    case 'split':
      return b !== 0 ? String(Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b) : null;
    case 'rem':
      return b !== 0 ? String(a % b) : null;
    case 'match':
      return a === b ? 'allow' : 'deny';
    case 'mismatch':
      return a !== b ? 'allow' : 'deny';
    case 'under':
      return a < b ? 'allow' : 'deny';
    case 'atmost':
      return a <= b ? 'allow' : 'deny';
    case 'over':
      return a > b ? 'allow' : 'deny';
    case 'atleast':
      return a >= b ? 'allow' : 'deny';
    default:
      return null;
  }
}

export class Optimizer {
  public optimize(instructions: TACInstruction[]): OptimizerResult {
    const startTime = performance.now();
    const logs: OptimizationLog[] = [];
    let current = instructions.map((inst) => ({ ...inst }));

    // Pass 1 & 2: Constant Propagation + Constant Folding + Algebraic Simplification
    const constMap = new Map<string, string>();

    current = current.map((inst) => {
      // Clear constants at labels/loops/function boundaries for soundness
      if (inst.op === 'LABEL' || inst.op === 'FUNC_BEGIN' || inst.op === 'FUNC_END') {
        constMap.clear();
        return inst;
      }

      // Propagate constants into arg1 / arg2 (only for compiler temporaries tN to stay safe across loops)
      if (inst.arg1 && constMap.has(inst.arg1) && /^t\d+$/.test(inst.arg1)) {
        const val = constMap.get(inst.arg1)!;
        const oldText = inst.text;
        inst.arg1 = val;
        inst.text = this.rebuildText(inst);
        logs.push({
          pass: 'Constant Propagation',
          before: oldText,
          after: inst.text,
          reason: `Substituted known constant ${val} for temporary.`,
        });
      }
      if (inst.arg2 && constMap.has(inst.arg2) && /^t\d+$/.test(inst.arg2)) {
        const val = constMap.get(inst.arg2)!;
        const oldText = inst.text;
        inst.arg2 = val;
        inst.text = this.rebuildText(inst);
        logs.push({
          pass: 'Constant Propagation',
          before: oldText,
          after: inst.text,
          reason: `Substituted known constant ${val} for temporary.`,
        });
      }

      // Constant Folding
      if (inst.op === 'BINARY' && isNumericLiteral(inst.arg1) && isNumericLiteral(inst.arg2) && inst.operator) {
        const folded = evalBinaryConstant(Number(inst.arg1), inst.operator, Number(inst.arg2));
        if (folded !== null && inst.result) {
          const oldText = inst.text;
          inst.op = 'ASSIGN';
          inst.arg1 = folded;
          inst.operator = undefined;
          inst.arg2 = undefined;
          inst.text = `${inst.result} = ${folded}`;
          constMap.set(inst.result, folded);
          logs.push({
            pass: 'Constant Folding',
            before: oldText,
            after: inst.text,
            reason: `Evaluated constant expression at compile time.`,
          });
          return inst;
        }
      }

      // Algebraic Simplification
      if (inst.op === 'BINARY' && inst.result && inst.arg1 && inst.arg2 && inst.operator) {
        const oldText = inst.text;
        if ((inst.operator === 'boost' && inst.arg2 === '0') || (inst.operator === 'drain' && inst.arg2 === '0')) {
          inst.op = 'ASSIGN';
          inst.operator = undefined;
          inst.arg2 = undefined;
          inst.text = `${inst.result} = ${inst.arg1}`;
          logs.push({
            pass: 'Algebraic Simplification',
            before: oldText,
            after: inst.text,
            reason: `Identity operation (${inst.operator} 0) simplified.`,
          });
        } else if (inst.operator === 'amp' && inst.arg2 === '1') {
          inst.op = 'ASSIGN';
          inst.operator = undefined;
          inst.arg2 = undefined;
          inst.text = `${inst.result} = ${inst.arg1}`;
          logs.push({
            pass: 'Algebraic Simplification',
            before: oldText,
            after: inst.text,
            reason: `Multiplicative identity (amp 1) simplified.`,
          });
        } else if (inst.operator === 'amp' && (inst.arg2 === '0' || inst.arg1 === '0')) {
          inst.op = 'ASSIGN';
          inst.arg1 = '0';
          inst.operator = undefined;
          inst.arg2 = undefined;
          inst.text = `${inst.result} = 0`;
          logs.push({
            pass: 'Algebraic Simplification',
            before: oldText,
            after: inst.text,
            reason: `Multiplication by zero always yields 0.`,
          });
        }
      }

      if (inst.op === 'ASSIGN' && inst.result && inst.arg1 && isNumericLiteral(inst.arg1)) {
        constMap.set(inst.result, inst.arg1);
      }

      return inst;
    });

    // Pass 3: Common Subexpression Elimination (within basic blocks)
    const exprMap = new Map<string, string>();
    current = current.map((inst) => {
      if (inst.op === 'LABEL' || inst.op === 'GOTO' || inst.op === 'IF_FALSE' || inst.op === 'FUNC_BEGIN') {
        exprMap.clear();
        return inst;
      }
      if (inst.op === 'BINARY' && inst.arg1 && inst.operator && inst.arg2 && inst.result) {
        const key = `${inst.arg1} ${inst.operator} ${inst.arg2}`;
        if (exprMap.has(key)) {
          const prevRes = exprMap.get(key)!;
          const oldText = inst.text;
          inst.op = 'ASSIGN';
          inst.arg1 = prevRes;
          inst.operator = undefined;
          inst.arg2 = undefined;
          inst.text = `${inst.result} = ${prevRes}`;
          logs.push({
            pass: 'Common Subexpression Elimination',
            before: oldText,
            after: inst.text,
            reason: `Reused previously computed result '${prevRes}' for '${key}'.`,
          });
        } else {
          exprMap.set(key, inst.result);
        }
      }
      return inst;
    });

    // Pass 4: Dead Code Elimination for unused temporaries (tN)
    const usedVars = new Set<string>();
    for (const inst of current) {
      if (inst.arg1) usedVars.add(inst.arg1);
      if (inst.arg2) usedVars.add(inst.arg2);
    }

    const filtered: TACInstruction[] = [];
    for (const inst of current) {
      if (
        (inst.op === 'ASSIGN' || inst.op === 'BINARY' || inst.op === 'UNARY') &&
        inst.result &&
        /^t\d+$/.test(inst.result) &&
        !usedVars.has(inst.result)
      ) {
        logs.push({
          pass: 'Dead Code Elimination',
          before: inst.text,
          after: '<removed>',
          reason: `Temporary '${inst.result}' is never referenced after assignment.`,
        });
        continue;
      }
      filtered.push(inst);
    }

    const optimizedInstructions = filtered.map((inst, idx) => ({
      ...inst,
      index: idx + 1,
    }));

    const origCount = instructions.length;
    const optCount = optimizedInstructions.length;
    const reductionPercent =
      origCount > 0 ? Math.max(0, Math.round(((origCount - optCount) / origCount) * 100)) : 0;

    return {
      originalInstructions: instructions,
      optimizedInstructions,
      logs,
      reductionPercent,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  private rebuildText(inst: TACInstruction): string {
    switch (inst.op) {
      case 'ASSIGN':
        return `${inst.result} = ${inst.arg1}`;
      case 'BINARY':
        return `${inst.result} = ${inst.arg1} ${inst.operator} ${inst.arg2}`;
      case 'UNARY':
        return `${inst.result} = ${inst.operator}${inst.arg1}`;
      case 'IF_FALSE':
        return `IF_FALSE ${inst.arg1} GOTO ${inst.result}`;
      case 'PARAM':
        return `PARAM ${inst.arg1}`;
      case 'RETURN':
        return `RETURN ${inst.arg1 ?? ''}`.trim();
      default:
        return inst.text;
    }
  }
}
