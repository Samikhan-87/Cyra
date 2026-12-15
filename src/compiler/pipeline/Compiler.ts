import type { Diagnostic } from '../diagnostics/Diagnostic';
import { IRGenerator, type IRResult } from '../intermediate/IRGenerator';
import { Lexer, type LexerResult } from '../lexer/Lexer';
import { Optimizer, type OptimizerResult } from '../optimizer/Optimizer';
import { Parser, type ParserResult } from '../parser/Parser';
import { SemanticAnalyzer, type SemanticResult } from '../semantic/SemanticAnalyzer';
import { TargetCodeGenerator, type TargetCodeResult } from '../target/TargetCodeGenerator';
import { CyraInterpreter, type ExecutionResult } from './Interpreter';

export type CompilerPhaseId =
  | 'lexical'
  | 'syntax'
  | 'semantic'
  | 'intermediate'
  | 'optimizer'
  | 'target';

export type PhaseStatus = 'idle' | 'success' | 'error' | 'blocked';

export interface PhaseTraceEntry {
  phase: CompilerPhaseId;
  label: string;
  status: PhaseStatus;
  durationMs: number;
  errorCount: number;
  recordsGenerated: number;
}

export interface CompilationResult {
  success: boolean;
  lexer: LexerResult;
  parser: ParserResult | null;
  semantic: SemanticResult | null;
  ir: IRResult | null;
  optimizer: OptimizerResult | null;
  target: TargetCodeResult | null;
  execution: ExecutionResult | null;
  diagnostics: Diagnostic[];
  warnings: Diagnostic[];
  phaseStatuses: Record<CompilerPhaseId, PhaseStatus>;
  phaseTrace: PhaseTraceEntry[];
  totalDurationMs: number;
}

export class CyraCompiler {
  public static tokenizeOnly(source: string): LexerResult {
    return new Lexer(source).tokenize();
  }

  public static compile(source: string, executeProgram = true): CompilationResult {
    const pipelineStart = performance.now();
    const diagnostics: Diagnostic[] = [];
    const warnings: Diagnostic[] = [];

    const phaseStatuses: Record<CompilerPhaseId, PhaseStatus> = {
      lexical: 'idle',
      syntax: 'blocked',
      semantic: 'blocked',
      intermediate: 'blocked',
      optimizer: 'blocked',
      target: 'blocked',
    };

    const phaseTrace: PhaseTraceEntry[] = [];

    // 1. Lexical Analysis
    const lexer = new Lexer(source).tokenize();
    diagnostics.push(...lexer.errors);
    phaseStatuses.lexical = lexer.errors.length === 0 ? 'success' : 'error';
    phaseTrace.push({
      phase: 'lexical',
      label: 'Lexical Analyzer',
      status: phaseStatuses.lexical,
      durationMs: lexer.durationMs,
      errorCount: lexer.errors.length,
      recordsGenerated: lexer.tokens.length,
    });

    if (lexer.errors.length > 0) {
      return {
        success: false,
        lexer,
        parser: null,
        semantic: null,
        ir: null,
        optimizer: null,
        target: null,
        execution: null,
        diagnostics,
        warnings,
        phaseStatuses,
        phaseTrace,
        totalDurationMs: Number((performance.now() - pipelineStart).toFixed(3)),
      };
    }

    // 2. Syntax Analysis
    const parser = new Parser(lexer.tokens).parse();
    diagnostics.push(...parser.errors);
    phaseStatuses.syntax = parser.errors.length === 0 && parser.ast ? 'success' : 'error';
    phaseTrace.push({
      phase: 'syntax',
      label: 'Syntax Analyzer',
      status: phaseStatuses.syntax,
      durationMs: parser.durationMs,
      errorCount: parser.errors.length,
      recordsGenerated: parser.nodeCount,
    });

    if (parser.errors.length > 0 || !parser.ast) {
      return {
        success: false,
        lexer,
        parser,
        semantic: null,
        ir: null,
        optimizer: null,
        target: null,
        execution: null,
        diagnostics,
        warnings,
        phaseStatuses,
        phaseTrace,
        totalDurationMs: Number((performance.now() - pipelineStart).toFixed(3)),
      };
    }

    // 3. Semantic Analysis & Symbol Table
    const semantic = new SemanticAnalyzer().analyze(parser.ast);
    diagnostics.push(...semantic.errors);
    warnings.push(...semantic.warnings);
    phaseStatuses.semantic = semantic.errors.length === 0 ? 'success' : 'error';
    phaseTrace.push({
      phase: 'semantic',
      label: 'Semantic Analyzer',
      status: phaseStatuses.semantic,
      durationMs: semantic.durationMs,
      errorCount: semantic.errors.length,
      recordsGenerated: semantic.symbolTable.length,
    });

    if (semantic.errors.length > 0) {
      return {
        success: false,
        lexer,
        parser,
        semantic,
        ir: null,
        optimizer: null,
        target: null,
        execution: null,
        diagnostics,
        warnings,
        phaseStatuses,
        phaseTrace,
        totalDurationMs: Number((performance.now() - pipelineStart).toFixed(3)),
      };
    }

    // 4. Intermediate Code Generation (TAC)
    const ir = new IRGenerator().generate(parser.ast);
    phaseStatuses.intermediate = 'success';
    phaseTrace.push({
      phase: 'intermediate',
      label: 'Intermediate Code Generator',
      status: 'success',
      durationMs: ir.durationMs,
      errorCount: 0,
      recordsGenerated: ir.instructions.length,
    });

    // 5. Code Optimization
    const optimizer = new Optimizer().optimize(ir.instructions);
    phaseStatuses.optimizer = 'success';
    phaseTrace.push({
      phase: 'optimizer',
      label: 'Code Optimizer',
      status: 'success',
      durationMs: optimizer.durationMs,
      errorCount: 0,
      recordsGenerated: optimizer.logs.length,
    });

    // 6. Target Code Generation
    const target = new TargetCodeGenerator().generate(optimizer.optimizedInstructions);
    phaseStatuses.target = 'success';
    phaseTrace.push({
      phase: 'target',
      label: 'Target Code Generator',
      status: 'success',
      durationMs: target.durationMs,
      errorCount: 0,
      recordsGenerated: target.instructions.length,
    });

    // Optional Safe Execution for Output Panel
    const execution = executeProgram ? new CyraInterpreter().execute(parser.ast) : null;

    return {
      success: true,
      lexer,
      parser,
      semantic,
      ir,
      optimizer,
      target,
      execution,
      diagnostics,
      warnings,
      phaseStatuses,
      phaseTrace,
      totalDurationMs: Number((performance.now() - pipelineStart).toFixed(3)),
    };
  }
}
