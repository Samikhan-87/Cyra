export type CyraType = 'num' | 'dec' | 'text' | 'bool' | 'void' | 'unknown';

export interface SourceLoc {
  line: number;
  column: number;
}

export type ASTNode =
  | ProgramNode
  | ModuleNode
  | BlockNode
  | VarDeclNode
  | FuncDeclNode
  | GuardStmtNode
  | WhileStmtNode
  | ForStmtNode
  | ExprStmtNode
  | ExpressionNode;

export type StatementNode =
  | BlockNode
  | VarDeclNode
  | FuncDeclNode
  | GuardStmtNode
  | WhileStmtNode
  | ForStmtNode
  | ExprStmtNode;

export type ExpressionNode =
  | BinaryExprNode
  | UnaryExprNode
  | UpdateExprNode
  | AssignExprNode
  | CallExprNode
  | IdentifierNode
  | LiteralNode
  | GroupingExprNode;

export interface ProgramNode {
  kind: 'Program';
  modules: ModuleNode[];
  loc: SourceLoc;
}

export interface ModuleNode {
  kind: 'Module';
  name: string;
  body: StatementNode[];
  loc: SourceLoc;
}

export interface BlockNode {
  kind: 'Block';
  statements: StatementNode[];
  loc: SourceLoc;
}

export interface VarDeclNode {
  kind: 'VariableDeclaration';
  dataType: CyraType;
  name: string;
  initializer: ExpressionNode | null;
  loc: SourceLoc;
}

export interface ParameterNode {
  dataType: CyraType;
  name: string;
  loc: SourceLoc;
}

export interface FuncDeclNode {
  kind: 'FunctionDeclaration';
  returnType: CyraType;
  name: string;
  params: ParameterNode[];
  body: BlockNode;
  loc: SourceLoc;
}

export interface GuardStmtNode {
  kind: 'GuardStatement';
  condition: ExpressionNode;
  guardBlock: BlockNode;
  fallbackBlock: BlockNode | null;
  loc: SourceLoc;
}

export interface WhileStmtNode {
  kind: 'WhileStatement';
  condition: ExpressionNode;
  body: BlockNode;
  loc: SourceLoc;
}

export interface ForStmtNode {
  kind: 'ForStatement';
  initializer: VarDeclNode | ExpressionNode | null;
  condition: ExpressionNode | null;
  update: ExpressionNode | null;
  body: BlockNode;
  loc: SourceLoc;
}

export interface ExprStmtNode {
  kind: 'ExpressionStatement';
  expression: ExpressionNode;
  loc: SourceLoc;
}

export interface BinaryExprNode {
  kind: 'BinaryExpression';
  operator: string;
  left: ExpressionNode;
  right: ExpressionNode;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface UnaryExprNode {
  kind: 'UnaryExpression';
  operator: string;
  operand: ExpressionNode;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface UpdateExprNode {
  kind: 'UpdateExpression';
  operator: '++' | '--';
  operand: IdentifierNode;
  prefix: boolean;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface AssignExprNode {
  kind: 'AssignmentExpression';
  operator: '=' | '+=' | '-=' | '*=' | '/=';
  target: string;
  value: ExpressionNode;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface CallExprNode {
  kind: 'CallExpression';
  callee: string;
  args: ExpressionNode[];
  isBuiltin?: boolean;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface IdentifierNode {
  kind: 'Identifier';
  name: string;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface LiteralNode {
  kind: 'Literal';
  valueType: 'num' | 'dec' | 'text' | 'bool' | 'char';
  raw: string;
  value: number | string | boolean;
  inferredType?: CyraType;
  loc: SourceLoc;
}

export interface GroupingExprNode {
  kind: 'GroupingExpression';
  expression: ExpressionNode;
  inferredType?: CyraType;
  loc: SourceLoc;
}
