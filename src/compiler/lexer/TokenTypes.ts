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

export interface ReservedWordSpec {
  word: string;
  tokenType: 'KEYWORD' | 'DATA_TYPE';
  category: 'Program Structure' | 'Declaration' | 'Data Type' | 'Conditional' | 'Loop';
  cppEquivalent: string;
  whereUsed: string;
  example: string;
}

export const CYRA_RESERVED_WORD_SPECS: ReservedWordSpec[] = [
  {
    word: 'module',
    tokenType: 'KEYWORD',
    category: 'Program Structure',
    cppEquivalent: 'namespace / int main()',
    whereUsed: 'Top-level program container enclosing all statements and functions',
    example: 'module SecurityApp { ... }',
  },
  {
    word: 'define',
    tokenType: 'KEYWORD',
    category: 'Declaration',
    cppEquivalent: 'Typed variable/fn declaration',
    whereUsed: 'Declares typed variables, user-defined functions, and scan loop counters',
    example: 'define num port = 443;',
  },
  {
    word: 'num',
    tokenType: 'DATA_TYPE',
    category: 'Data Type',
    cppEquivalent: 'int',
    whereUsed: 'Integer variable declarations, parameters, and numeric function return types',
    example: 'define num marks = 85;',
  },
  {
    word: 'dec',
    tokenType: 'DATA_TYPE',
    category: 'Data Type',
    cppEquivalent: 'double / float',
    whereUsed: 'Floating-point decimal declarations, parameters, and precision arithmetic',
    example: 'define dec ratio = 3.14;',
  },
  {
    word: 'text',
    tokenType: 'DATA_TYPE',
    category: 'Data Type',
    cppEquivalent: 'std::string',
    whereUsed: 'String declarations, parameters, and textual output/encoding',
    example: 'define text user = "Ahmed";',
  },
  {
    word: 'bool',
    tokenType: 'DATA_TYPE',
    category: 'Data Type',
    cppEquivalent: 'bool',
    whereUsed: 'Boolean state flags (allow / deny) used in guard & cycle conditions',
    example: 'define bool passed = allow;',
  },
  {
    word: 'guard',
    tokenType: 'KEYWORD',
    category: 'Conditional',
    cppEquivalent: 'if',
    whereUsed: 'Conditional branch executing when relational/logical condition evaluates to allow',
    example: 'guard (marks atleast 50) { emit("Pass"); }',
  },
  {
    word: 'fallback',
    tokenType: 'KEYWORD',
    category: 'Conditional',
    cppEquivalent: 'else',
    whereUsed: 'Alternative branch paired with guard when the guard condition is deny',
    example: 'fallback { emit("Fail"); }',
  },
  {
    word: 'cycle',
    tokenType: 'KEYWORD',
    category: 'Loop',
    cppEquivalent: 'while',
    whereUsed: 'Pre-test loop repeating while a relational or logical condition stays allow',
    example: 'cycle (i atmost 5) { i bump; }',
  },
  {
    word: 'scan',
    tokenType: 'KEYWORD',
    category: 'Loop',
    cppEquivalent: 'for',
    whereUsed: 'Counter-controlled loop with initializer, stop condition, and step update',
    example: 'scan (define num i = 0; i under 5; i bump) { ... }',
  },
];

export interface OperatorSpec {
  operator: string;
  category: OperatorCategory;
  cppSymbol: string;
  whereUsed: string;
  example: string;
}

export const CYRA_OPERATOR_SPECS: OperatorSpec[] = [
  {
    operator: '=',
    category: 'ASSIGNMENT',
    cppSymbol: '=',
    whereUsed: 'Variable initialization (define), assignment statements, and scan counter updates',
    example: 'define num a = 20;',
  },
  {
    operator: 'boost',
    category: 'ARITHMETIC',
    cppSymbol: '+',
    whereUsed: 'Arithmetic addition & text concatenation expressions',
    example: 'define num sum = a boost b;',
  },
  {
    operator: 'drain',
    category: 'ARITHMETIC',
    cppSymbol: '-',
    whereUsed: 'Arithmetic subtraction in expressions and countdowns',
    example: 'define num diff = b drain a;',
  },
  {
    operator: 'amp',
    category: 'ARITHMETIC',
    cppSymbol: '*',
    whereUsed: 'Arithmetic multiplication with higher precedence than boost/drain',
    example: 'define num area = w amp h;',
  },
  {
    operator: 'split',
    category: 'ARITHMETIC',
    cppSymbol: '/',
    whereUsed: 'Arithmetic division with higher precedence than boost/drain',
    example: 'define dec avg = total split 2;',
  },
  {
    operator: 'rem',
    category: 'ARITHMETIC',
    cppSymbol: '%',
    whereUsed: 'Modulo remainder in parity/divisibility checks',
    example: 'guard ((x rem 2) match 0) { ... }',
  },
  {
    operator: 'match',
    category: 'RELATIONAL',
    cppSymbol: '==',
    whereUsed: 'Equality comparison inside guard, cycle, and scan conditions',
    example: 'guard (pin match 1234) { ... }',
  },
  {
    operator: 'mismatch',
    category: 'RELATIONAL',
    cppSymbol: '!=',
    whereUsed: 'Inequality comparison inside guard, cycle, and scan conditions',
    example: 'guard (status mismatch deny) { ... }',
  },
  {
    operator: 'over',
    category: 'RELATIONAL',
    cppSymbol: '>',
    whereUsed: 'Greater-than comparison inside guard, cycle, and scan conditions',
    example: 'guard (score over 90) { ... }',
  },
  {
    operator: 'under',
    category: 'RELATIONAL',
    cppSymbol: '<',
    whereUsed: 'Less-than comparison inside guard, cycle, and scan conditions',
    example: 'scan (define num i = 0; i under 5; i bump)',
  },
  {
    operator: 'atleast',
    category: 'RELATIONAL',
    cppSymbol: '>=',
    whereUsed: 'Greater-than-or-equal check in threshold guard & cycle conditions',
    example: 'guard (marks atleast 50) { ... }',
  },
  {
    operator: 'atmost',
    category: 'RELATIONAL',
    cppSymbol: '<=',
    whereUsed: 'Less-than-or-equal check in bounded cycle & scan loop conditions',
    example: 'cycle (i atmost 3) { ... }',
  },
  {
    operator: 'and',
    category: 'LOGICAL',
    cppSymbol: '&&',
    whereUsed: 'Logical AND combining two boolean/relational conditions in guard/cycle',
    example: 'guard (hasKey and isAdmin) { ... }',
  },
  {
    operator: 'or',
    category: 'LOGICAL',
    cppSymbol: '||',
    whereUsed: 'Logical OR combining alternative conditions in guard/cycle',
    example: 'guard (isAdmin or hasToken) { ... }',
  },
  {
    operator: 'invert',
    category: 'LOGICAL',
    cppSymbol: '!',
    whereUsed: 'Unary logical NOT negating a boolean expression or flag',
    example: 'guard (invert locked) { ... }',
  },
  {
    operator: 'bump',
    category: 'INC_DEC',
    cppSymbol: '++',
    whereUsed: 'Postfix increment (+1) on counter variables in statements & scan updates',
    example: 'i bump;',
  },
  {
    operator: 'drop',
    category: 'INC_DEC',
    cppSymbol: '--',
    whereUsed: 'Postfix decrement (-1) on counter variables in countdown loops',
    example: 'i drop;',
  },
];

export interface BuiltinOrLiteralSpec {
  lexeme: string;
  kind: 'BOOLEAN' | 'BUILTIN_FUNCTION' | 'DELIMITER';
  cppEquivalent: string;
  whereUsed: string;
  example: string;
}

export const CYRA_BOOLEAN_SPECS: BuiltinOrLiteralSpec[] = [
  {
    lexeme: 'allow',
    kind: 'BOOLEAN',
    cppEquivalent: 'true',
    whereUsed: 'Boolean literal representing true / enabled state in bool vars & conditions',
    example: 'define bool access = allow;',
  },
  {
    lexeme: 'deny',
    kind: 'BOOLEAN',
    cppEquivalent: 'false',
    whereUsed: 'Boolean literal representing false / blocked state in bool vars & conditions',
    example: 'define bool locked = deny;',
  },
];

export const CYRA_BUILTIN_SPECS: BuiltinOrLiteralSpec[] = [
  {
    lexeme: 'emit()',
    kind: 'BUILTIN_FUNCTION',
    cppEquivalent: 'std::cout <<',
    whereUsed: 'Standard output statement printing expressions, variables, or text',
    example: 'emit("Student Passed");',
  },
  {
    lexeme: 'ask()',
    kind: 'BUILTIN_FUNCTION',
    cppEquivalent: 'std::cin >>',
    whereUsed: 'Standard input call reading a value into a declared variable',
    example: 'define text name = ask();',
  },
  {
    lexeme: 'relay()',
    kind: 'BUILTIN_FUNCTION',
    cppEquivalent: 'return',
    whereUsed: 'Returns a computed result from a user-defined function',
    example: 'relay(a boost b);',
  },
  {
    lexeme: 'span()',
    kind: 'BUILTIN_FUNCTION',
    cppEquivalent: '.length()',
    whereUsed: 'Returns the character count of a text value or variable',
    example: 'define num len = span(msg);',
  },
  {
    lexeme: 'encode()',
    kind: 'BUILTIN_FUNCTION',
    cppEquivalent: 'std::to_string()',
    whereUsed: 'Converts a num, dec, or bool value into a text representation',
    example: 'define text s = encode(marks);',
  },
];

export const CYRA_DELIMITER_SPECS: BuiltinOrLiteralSpec[] = [
  { lexeme: '(', kind: 'DELIMITER', cppEquivalent: '(', whereUsed: 'Opens function params, guard/cycle/scan condition, or grouped expr', example: 'guard (a over 0)' },
  { lexeme: ')', kind: 'DELIMITER', cppEquivalent: ')', whereUsed: 'Closes function params, condition, or grouped expression', example: 'emit(result);' },
  { lexeme: '{', kind: 'DELIMITER', cppEquivalent: '{', whereUsed: 'Starts module, function, guard, fallback, or loop block scope', example: 'module App {' },
  { lexeme: '}', kind: 'DELIMITER', cppEquivalent: '}', whereUsed: 'Ends module, function, conditional, or loop block scope', example: '}' },
  { lexeme: '[', kind: 'DELIMITER', cppEquivalent: '[', whereUsed: 'Opens array index or collection bracket expression', example: 'arr[0]' },
  { lexeme: ']', kind: 'DELIMITER', cppEquivalent: ']', whereUsed: 'Closes array index or collection bracket expression', example: 'arr[i]' },
  { lexeme: ';', kind: 'DELIMITER', cppEquivalent: ';', whereUsed: 'Statement terminator ending declarations, assignments, calls, and scan clauses', example: 'define num x = 5;' },
  { lexeme: ',', kind: 'DELIMITER', cppEquivalent: ',', whereUsed: 'Separates parameters in function declarations and arguments in calls', example: 'add(num a, num b)' },
  { lexeme: '.', kind: 'DELIMITER', cppEquivalent: '.', whereUsed: 'Member access delimiter (and decimal point inside floating-point literals)', example: 'pkt.size' },
];
