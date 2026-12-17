export interface SampleProgram {
  id: string;
  fileName: string;
  title: string;
  category: 'Core' | 'Control Flow' | 'Functions & Types' | 'Error Demos' | 'Capstone';
  description: string;
  code: string;
}

export const CYRA_SAMPLES: SampleProgram[] = [
  {
    id: 'student-management',
    fileName: 'student_management.cyra',
    title: 'Complete Student Management',
    category: 'Capstone',
    description: 'Full Cyber-CYRA demonstration across all compiler phases.',
    code: `// Cyber-CYRA Complete Student Management Program (Inspired by C++)
// module = program entry container (like C++ namespace / main block)
module StudentManagement {

    // define = variable declaration; text = std::string, num = int, bool = bool
    // allow = C++ true, deny = C++ false
    define text student = "Ahmed";
    define num marks = 85;
    define bool passed = allow;

    // guard / fallback = C++ if / else; atleast = >=
    guard (marks atleast 50) {
        emit("Student Passed"); // emit() prints output (like C++ std::cout)
    }
    fallback {
        emit("Student Failed"); // prints fallback output (like C++ else + std::cout)
    }

    // scan = C++ for loop; atmost = <=; boost = +
    scan (define num i = 1; i atmost 3; i = i boost 1) {
        emit(i); // prints loop counter value
    }

}`,
  },
  {
    id: 'hello-world',
    fileName: 'hello_world.cyra',
    title: 'Hello World',
    category: 'Core',
    description: 'Minimal Cyber-CYRA module with emit() output.',
    code: `// Cyber-CYRA Hello World (Inspired by C++)
module HelloWorld {
    // define text = C++ std::string declaration
    define text greeting = "Hello from CYRA Compiler Studio!";
    emit(greeting); // emit() prints the value (like C++ std::cout)
}`,
  },
  {
    id: 'arithmetic',
    fileName: 'arithmetic.cyra',
    title: 'Arithmetic Operations',
    category: 'Core',
    description: 'Demonstrates Cyber word operators (boost, drain, amp, split) and constant folding.',
    code: `// Cyber-CYRA Arithmetic Demo (boost = +, drain = -, amp = *, split = /)
module ArithmeticDemo {
    // num = C++ int, dec = C++ double
    define num a = 10;
    define num b = 20;
    define num folded = 10 amp 2 boost 5; // 10 * 2 + 5 (constant folded)
    define num sum = a boost b;           // a + b
    define num diff = b drain a;          // b - a
    define num prod = a amp b;            // a * b
    define dec ratio = 15.5 split 2.5;    // 15.5 / 2.5

    emit(folded); // prints folded constant (like C++ std::cout)
    emit(sum);    // prints sum
    emit(diff);   // prints difference
    emit(prod);   // prints product
    emit(ratio);  // prints decimal ratio
}`,
  },
  {
    id: 'variables',
    fileName: 'variables.cyra',
    title: 'Variable Declarations',
    category: 'Core',
    description: 'All four Cyber-CYRA primitive data types (num, dec, text, bool).',
    code: `// Cyber-CYRA Primitive Data Types (Inspired by C++)
module VariablesDemo {
    define num count = 42;       // num = C++ int
    define dec pi = 3.14159;     // dec = C++ double
    define text lang = "CYRA";   // text = C++ std::string
    define bool active = allow;  // bool = C++ bool (allow = true)

    count = count boost 8;       // boost = +
    emit(lang);                  // prints lang (like C++ std::cout)
    emit(count);                 // prints count
    emit(pi);                    // prints pi
    emit(active);                // prints active
}`,
  },
  {
    id: 'conditionals',
    fileName: 'conditionals.cyra',
    title: 'Conditional Statements',
    category: 'Control Flow',
    description: 'Uses guard, fallback, and atleast (>=).',
    code: `// Cyber-CYRA Conditional Branching (guard/fallback = C++ if/else)
module Decision {
    define num age = 20; // num = C++ int

    // guard = C++ if; atleast = >=
    guard (age atleast 18) {
        emit("Adult"); // prints "Adult" (like C++ std::cout)
    }
    // fallback = C++ else
    fallback {
        emit("Minor"); // prints "Minor" (like C++ std::cout)
    }
}`,
  },
  {
    id: 'while-loop',
    fileName: 'cycle_loop.cyra',
    title: 'Cycle Loop (While)',
    category: 'Control Flow',
    description: 'Condition-controlled cycle loop with boost increment.',
    code: `// Cyber-CYRA Cycle Loop (cycle = C++ while; atmost = <=; boost = +)
module CycleExample {
    define num i = 1; // num = C++ int

    cycle (i atmost 5) {
        emit(i);          // prints current value of i (like C++ std::cout)
        i = i boost 1;    // i = i + 1
    }
}`,
  },
  {
    id: 'for-loop',
    fileName: 'scan_loop.cyra',
    title: 'Scan Loop (For)',
    category: 'Control Flow',
    description: 'Counter-controlled scan loop.',
    code: `// Cyber-CYRA Scan Loop (scan = C++ for; under = <; boost = +)
module ScanExample {
    scan (define num i = 0; i under 5; i = i boost 1) {
        emit(i); // prints loop variable i (like C++ std::cout)
    }
}`,
  },
  {
    id: 'nested-loops',
    fileName: 'nested_loops.cyra',
    title: 'Nested Loops',
    category: 'Control Flow',
    description: 'Nested scan and cycle loops with bump (++) operator.',
    code: `// Cyber-CYRA Nested Loops (scan/cycle = C++ for/while; bump = ++)
module NestedLoops {
    scan (define num row = 1; row atmost 3; row bump) {
        define num col = 1;
        cycle (col atmost 2) {
            emit(row amp 10 boost col); // prints computed value (like C++ std::cout)
            col bump;
        }
    }
}`,
  },
  {
    id: 'functions',
    fileName: 'functions.cyra',
    title: 'User-Defined Functions',
    category: 'Functions & Types',
    description: 'Defines and calls a typed function with relay() (C++ return).',
    code: `// Cyber-CYRA Functions (relay() = C++ return)
module Calculator {
    // define num add(...) = C++ int add(int a, int b)
    define num add(num a, num b) {
        relay(a boost b); // relay() returns the value (like C++ return)
    }

    define num result = add(10, 20);
    emit(result); // prints result (like C++ std::cout)
}`,
  },
  {
    id: 'strings',
    fileName: 'strings.cyra',
    title: 'String Operations',
    category: 'Functions & Types',
    description: 'Uses text variables, span() (length), and encode() (toText).',
    code: `// Cyber-CYRA String Operations (span = .length(), encode = std::to_string())
module StringOps {
    define text name = "CYRA";                        // text = C++ std::string
    define num len = span(name);                      // span() = C++ .length()
    define text msg = "Length is: " boost encode(len); // encode() = C++ std::to_string()

    emit(name); // prints name (like C++ std::cout)
    emit(msg);  // prints message
}`,
  },
  {
    id: 'booleans',
    fileName: 'booleans.cyra',
    title: 'Boolean Operations',
    category: 'Functions & Types',
    description: 'Cyber logical and, or, invert with allow/deny booleans.',
    code: `// Cyber-CYRA Boolean Logic (allow/deny = true/false; and/or = &&/||)
module BooleanLogic {
    define bool hasId = allow;
    define bool hasTicket = deny;
    define num score = 92;

    // guard / fallback = C++ if / else; atleast = >=
    guard (hasId and (score atleast 80 or hasTicket)) {
        emit("Access Granted"); // prints result (like C++ std::cout)
    }
    fallback {
        emit("Access Denied");  // prints fallback result
    }
}`,
  },
  {
    id: 'lexical-error',
    fileName: 'err_lexical.cyra',
    title: 'Invalid Lexical Input',
    category: 'Error Demos',
    description: 'Triggers DFA error state qERR on legacy C++ symbols, invalid chars & strings.',
    code: `// Lexical Error Demo (invalid symbol $, legacy '+' symbol, unterminated string, malformed decimal)
module LexicalErrorDemo {
    define num price = 99$;
    define num sum = 10 + 20;
    define text broken = "unterminated string;
    define dec badNum = 12.;
}`,
  },
  {
    id: 'syntax-error',
    fileName: 'err_syntax.cyra',
    title: 'Syntax Error Example',
    category: 'Error Demos',
    description: 'Triggers parser diagnostics for missing semicolon and brace.',
    code: `// Syntax Error Demo (missing C++-style semicolon and closing brace)
module SyntaxErrorDemo {
    define num x = 10
    guard (x over 5) {
        emit("Missing semicolon above");
}`,
  },
  {
    id: 'semantic-error',
    fileName: 'err_semantic.cyra',
    title: 'Semantic Error Example',
    category: 'Error Demos',
    description: 'Triggers type mismatch, undeclared variable, and duplicate errors.',
    code: `// Semantic Error Demo (type mismatch, duplicate define, undeclared variable)
module SemanticErrorDemo {
    define num age = "twenty";
    define num x = 10;
    define num x = 20;
    emit(unknownVariable);
}`,
  },
];
