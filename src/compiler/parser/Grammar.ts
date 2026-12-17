/**
 * CYRA Formal EBNF Grammar
 *
 * Inspired by C++ syntax structure:
 *  - module blocks (similar to C++ namespace / main)
 *  - define typed declarations (num=int, dec=double, text=std::string, bool=bool)
 *  - guard / fallback conditionals (equivalent to C++ if / else)
 *  - while and for loops with C++-style header expressions
 */

export interface GrammarRule {
  nonTerminal: string;
  production: string;
  description: string;
}

export const CYRA_EBNF_GRAMMAR: GrammarRule[] = [
  {
    nonTerminal: 'Program',
    production: 'ModuleDecl+',
    description: 'One or more top-level CYRA modules',
  },
  {
    nonTerminal: 'ModuleDecl',
    production: '"module" IDENTIFIER "{" Statement* "}"',
    description: 'Top-level module container',
  },
  {
    nonTerminal: 'Statement',
    production: 'VarDecl | FuncDecl | GuardStmt | WhileStmt | ForStmt | Block | ExprStmt',
    description: 'Any valid CYRA statement',
  },
  {
    nonTerminal: 'VarDecl',
    production: '"define" DataType IDENTIFIER ( "=" Expression )? ";"',
    description: 'Typed variable declaration',
  },
  {
    nonTerminal: 'FuncDecl',
    production: '"define" DataType IDENTIFIER "(" ParamList? ")" Block',
    description: 'User-defined function declaration',
  },
  {
    nonTerminal: 'ParamList',
    production: 'DataType IDENTIFIER ( "," DataType IDENTIFIER )*',
    description: 'Comma-separated typed parameters',
  },
  {
    nonTerminal: 'GuardStmt',
    production: '"guard" "(" Expression ")" Block ( "fallback" Block )?',
    description: 'Conditional branch with optional fallback',
  },
  {
    nonTerminal: 'WhileStmt',
    production: '"cycle" "(" Expression ")" Block',
    description: 'Condition-controlled loop (C++ while)',
  },
  {
    nonTerminal: 'ForStmt',
    production: '"scan" "(" ( VarDecl | ExprStmt | ";" ) Expression? ";" Expression? ")" Block',
    description: 'Counter-controlled loop (C++ for)',
  },
  {
    nonTerminal: 'Block',
    production: '"{" Statement* "}"',
    description: 'Lexically scoped statement block',
  },
  {
    nonTerminal: 'ExprStmt',
    production: 'Expression ";"',
    description: 'Expression terminated by semicolon',
  },
  {
    nonTerminal: 'Expression',
    production: 'Assignment | LogicalOr | LogicalAnd | Equality | Relational | Additive | Multiplicative | Unary | Postfix | Primary',
    description: 'Pratt-parsed expression with standard precedence',
  },
  {
    nonTerminal: 'DataType',
    production: '"num" | "dec" | "text" | "bool"',
    description: 'CYRA primitive data types',
  },
];
