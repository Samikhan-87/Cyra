/**
 * CYRA (Custom Yet Revolutionary Architecture) — Language Token Specification
 *
 * Language Inspiration: C++
 * CYRA adapts C++'s statically typed, brace-delimited ({ }), semicolon-terminated (;)
 * imperative structure into a concise custom language with 10 reserved words:
 *   - module   -> Program container (C++ equivalent: namespace / int main() block)
 *   - define   -> Explicit declaration keyword (C++ style typed declarations)
 *   - num      -> Integer data type (C++ equivalent: int)
 *   - dec      -> Decimal floating-point type (C++ equivalent: double / float)
 *   - text     -> String data type (C++ equivalent: std::string)
 *   - bool     -> Boolean data type (C++ equivalent: bool)
 *   - guard    -> Conditional branch (C++ equivalent: if)
 *   - fallback -> Alternative branch (C++ equivalent: else)
 *   - while    -> Condition-controlled loop (C++ equivalent: while)
 *   - for      -> Counter-controlled loop (C++ equivalent: for)
 *
 * Built-in Functions (not reserved words):
 *   - emit()   -> Prints the value to output (C++ equivalent: std::cout <<)
 *   - ask()    -> Reads user input (C++ equivalent: std::cin >>)
 *   - give()   -> Returns a value from a function (C++ equivalent: return)
 *   - length() -> Returns string length (C++ equivalent: std::string::length())
 *   - toText() -> Converts value to text (C++ equivalent: std::to_string())
 */

export const CYRA_KEYWORDS = new Set<string>([
  'module',   // Program container (C++ equivalent: namespace / main() block)
  'define',   // Explicit variable or function declaration keyword (C++ style typed declarations)
  'guard',    // Conditional branch (C++ equivalent: if)
  'fallback', // Alternative conditional branch (C++ equivalent: else)
  'while',    // Condition-controlled loop (C++ equivalent: while)
  'for',      // Counter-controlled loop (C++ equivalent: for)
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
export const CYRA_BOOLEAN_LITERALS = new Set<string>(['true', 'false']);

export const CYRA_BUILTIN_FUNCTIONS = new Set<string>([
  'emit',   // Prints the value to output (C++ equivalent: std::cout <<)
  'ask',    // Reads user input (C++ equivalent: std::cin >>)
  'give',   // Returns a value from a function (C++ equivalent: return)
  'length', // Returns string length (C++ equivalent: std::string::length())
  'toText', // Converts value to string (C++ equivalent: std::to_string())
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

// C++-style arithmetic, assignment, relational, logical, and increment/decrement operators
export const OPERATOR_CATEGORIES: Record<string, OperatorCategory> = {
  '+': 'ARITHMETIC',
  '-': 'ARITHMETIC',
  '*': 'ARITHMETIC',
  '/': 'ARITHMETIC',
  '%': 'ARITHMETIC',
  '=': 'ASSIGNMENT',
  '+=': 'ASSIGNMENT',
  '-=': 'ASSIGNMENT',
  '*=': 'ASSIGNMENT',
  '/=': 'ASSIGNMENT',
  '==': 'RELATIONAL',
  '!=': 'RELATIONAL',
  '>': 'RELATIONAL',
  '<': 'RELATIONAL',
  '>=': 'RELATIONAL',
  '<=': 'RELATIONAL',
  '&&': 'LOGICAL',
  '||': 'LOGICAL',
  '!': 'LOGICAL',
  '++': 'INC_DEC',
  '--': 'INC_DEC',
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
