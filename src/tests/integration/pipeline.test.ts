import { describe, expect, it } from 'vitest';
import { CyraCompiler } from '../../compiler/pipeline/Compiler';
import { CYRA_SAMPLES } from '../../samples/samples';

describe('CYRA Full Compiler Pipeline Integration', () => {
  it('compiles and executes all valid sample programs without errors', () => {
    const validSamples = CYRA_SAMPLES.filter((s) => s.category !== 'Error Demos');
    for (const sample of validSamples) {
      const result = CyraCompiler.compile(sample.code, true);
      expect(result.success, `Expected ${sample.title} to compile cleanly`).toBe(true);
      expect(result.diagnostics).toHaveLength(0);
      expect(result.ir?.instructions.length).toBeGreaterThan(0);
      expect(result.target?.instructions.length).toBeGreaterThan(0);
    }
  });

  it('executes StudentManagement and produces expected output', () => {
    const studentSample = CYRA_SAMPLES.find((s) => s.id === 'student-management')!;
    const result = CyraCompiler.compile(studentSample.code, true);
    expect(result.success).toBe(true);
    expect(result.execution?.output).toEqual(['Student Passed', '1', '2', '3']);
  });

  it('folds constants in ArithmeticDemo', () => {
    const arithSample = CYRA_SAMPLES.find((s) => s.id === 'arithmetic')!;
    const result = CyraCompiler.compile(arithSample.code, true);
    expect(result.success).toBe(true);
    expect(result.optimizer?.logs.some((l) => l.pass === 'Constant Folding')).toBe(true);
    expect(result.execution?.output[0]).toBe('25');
  });

  it('halts dependent phases when an earlier phase fails', () => {
    const lexErr = CYRA_SAMPLES.find((s) => s.id === 'lexical-error')!;
    const r1 = CyraCompiler.compile(lexErr.code);
    expect(r1.success).toBe(false);
    expect(r1.phaseStatuses.lexical).toBe('error');
    expect(r1.phaseStatuses.syntax).toBe('blocked');

    const synErr = CYRA_SAMPLES.find((s) => s.id === 'syntax-error')!;
    const r2 = CyraCompiler.compile(synErr.code);
    expect(r2.success).toBe(false);
    expect(r2.phaseStatuses.syntax).toBe('error');
    expect(r2.phaseStatuses.semantic).toBe('blocked');

    const semErr = CYRA_SAMPLES.find((s) => s.id === 'semantic-error')!;
    const r3 = CyraCompiler.compile(semErr.code);
    expect(r3.success).toBe(false);
    expect(r3.phaseStatuses.semantic).toBe('error');
    expect(r3.phaseStatuses.intermediate).toBe('blocked');
  });
});
