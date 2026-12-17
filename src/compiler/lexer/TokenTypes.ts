/**
 * CYRA (Custom Yet Revolutionary Architecture) — Language Token Specification
 *
 * Language Inspiration: C++ structure with Pure Cyber-CYRA keywords & word operators.
 * CYRA adapts C++'s statically typed, brace-delimited ({ }), semicolon-terminated (;)
 * imperative structure into a pure cyber-themed language:
 *   - 10 Reserved Words:
 *       module   -> Program container (C++ equivalent: namespace / int main() block)
 *       define   -> Explicit declaration keyword (C++ style typed declarations)
 *       num      -> Integer data type (C++ equivalent: int)
 *       dec      -> Decimal floating-point type (C++ equivalent: double / float)
 *       text     -> String data type (C++ equivalent: std::string)
 *       bool     -> Boolean data type (C++ equivalent: bool)
 *       guard    -> Conditional branch (C++ equivalent: if)
 *       fallback -> Alternative branch (C++ equivalent: else)
 *       cycle    -> Condition-controlled loop (C++ equivalent: while)
 *       scan     -> Counter-controlled loop (C++ equivalent: for)
 *
 *   - 2 Boolean Literals (not reserved words):
 *       allow    -> Boolean true (C++ equivalent: true)
 *       deny     -> Boolean false (C++ equivalent: false)
 *
 *   - 5 Built-in Functions (not reserved words):
 *       emit()   -> Prints the value to output (C++ equivalent: std::cout <<)
 *       ask()    -> Reads user input (C++ equivalent: std::cin >>)
 *       relay()  -> Returns a value from a function (C++ equivalent: return)
 *       span()   -> Returns string length (C++ equivalent: std::string::length())
 *       encode() -> Converts value to text (C++ equivalent: std::to_string())
 *
 *   - Pure Cyber Operators:
 *       Assignment : =
 *       Arithmetic : boost (+), drain (-), amp (*), split (/), rem (%)
 *       Relational : match (==), mismatch (!=), over (>), under (<), atleast (>=), atmost (<=)
 *       Logical    : and (&&), or (||), invert (!)
 *       Inc / Dec  : bump (++), drop (--)
 */

export const CYRA_KEYWORDS = new Set<string>([
  'module',   // Program container (C++ equivalent: namespace / main() block)
  'define',   // Explicit variable or function declaration keyword (C++ style typed declarations)
  'guard',    // Conditional branch (C++ equivalent: if)
  'fallback', // Alternative conditional branch (C++ equivalent: else)
  'cycle',    // Condition-controlled loop (C++ equivalent: while)
  'scan',     // Counter-controlled loop (C++ equivalent: for)
]);

export const CYRA_DATA_TYPES = new Set<string>([
  'num',  // Integer data type (C++ equivalent: int)
  'dec',  // Decimal floating-point data type (C++ equivalent: double / float)
  'text', // String data type (C++ equivalent: std::string)
  'bool', // Boolean data type (C++ equivalent: bool)
]);

export const CYRA_RESERVED_WORDS = new Set<string>([
  ...CYRA_KEYWORDS,
  ...CYRA_DATA_TYPES,
]);

// Boolean literals (C++ equivalents: true, false)
export const CYRA_BOOLEAN_LITERALS = new Set<string>(['allow', 'deny']);

export const CYRA_BUILTIN_FUNCTIONS = new Set<string>([
  'emit',   // Prints the value to output (C++ equivalent: std::cout <<)
  'ask',    // Reads user input (C++ equivalent: std::cin >>)
  'relay',  // Returns a value from a function (C++ equivalent: return)
  'span',   // Returns string length (C++ equivalent: std::string::length())
  'encode', // Converts value to string (C++ equivalent: std::to_string())
]);

export type TokenType =
  | 'KEYWORD'
  | 'DATA_TYPE'
  | 'IDENTIFIER'
  | 'INTEGER'
  | 'DECIMAL'
  | 'STRING'
  | 'CHAR'
  | 'BOOLEAN'
  | 'OPERATOR'
  | 'DELIMITER'
  | 'COMMENT'
  | 'WHITESPACE'
  | 'EOF';

export type OperatorCategory =
  | 'ARITHMETIC'
  | 'ASSIGNMENT'
  | 'RELATIONAL'
  | 'LOGICAL'
  | 'INC_DEC';

// Pure Cyber-CYRA operators: `=` assignment + Cyber word operators
export const OPERATOR_CATEGORIES: Record<string, OperatorCategory> = {
  '=': 'ASSIGNMENT',
  boost: 'ARITHMETIC',
  drain: 'ARITHMETIC',
  amp: 'ARITHMETIC',
  split: 'ARITHMETIC',
  rem: 'ARITHMETIC',
  match: 'RELATIONAL',
  mismatch: 'RELATIONAL',
  over: 'RELATIONAL',
  under: 'RELATIONAL',
  atleast: 'RELATIONAL',
  atmost: 'RELATIONAL',
  and: 'LOGICAL',
  or: 'LOGICAL',
  invert: 'LOGICAL',
  bump: 'INC_DEC',
  drop: 'INC_DEC',
};

export const CYRA_WORD_OPERATORS = new Set<string>(
  Object.keys(OPERATOR_CATEGORIES).filter((op) => op !== '=')
);

// Legacy C++ operator symbols rejected in Pure Cyber-CYRA mode, with suggested Cyber replacements
export const DEPRECATED_SYMBOL_SUGGESTIONS: Record<string, string> = {
  '+': "Use 'boost' instead of '+'.",
  '-': "Use 'drain' instead of '-'.",
  '*': "Use 'amp' instead of '*'.",
  '/': "Use 'split' instead of '/'.",
  '%': "Use 'rem' instead of '%'.",
  '==': "Use 'match' instead of '=='.",
  '!=': "Use 'mismatch' instead of '!='.",
  '>': "Use 'over' instead of '>'.",
  '<': "Use 'under' instead of '<'.",
  '>=': "Use 'atleast' instead of '>='.",
  '<=': "Use 'atmost' instead of '<='.",
  '&&': "Use 'and' instead of '&&'.",
  '||': "Use 'or' instead of '||'.",
  '!': "Use 'invert' instead of '!'.",
  '++': "Use 'bump' instead of '++'.",
  '--': "Use 'drop' instead of '--'.",
  '+=': "Use 'x = x boost ...' instead of '+='.",
  '-=': "Use 'x = x drain ...' instead of '-='.",
  '*=': "Use 'x = x amp ...' instead of '*='.",
  '/=': "Use 'x = x split ...' instead of '/='.",
};

// C++-style brace blocks { }, parentheses ( ), brackets [ ], and statement terminator ;
export const DELIMITERS = new Set<string>([
  '(',
  ')',
  '{',
  '}',
  '[',
  ']',
  ';',
  ',',
  '.',
]);
