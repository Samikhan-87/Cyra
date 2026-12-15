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
    description: 'Full CYRA demonstration across all compiler phases.',
    code: `// CYRA Complete Student Management Program (Inspired by C++)
// module = program entry container (like C++ namespace / main block)
module StudentManagement {

    // define = variable declaration; text = std::string, num = int, bool = bool
    define text student = "Ahmed";
    define num marks = 85;
    define bool passed = true;

    // guard / fallback = C++ if / else conditional statements
    guard (marks >= 50) {
        emit("Student Passed"); // emit() prints the value (like C++ std::cout)
    }
    fallback {
        emit("Student Failed"); // prints fallback output (like C++ else + std::cout)
    }

    // C++-style counter for loop
    for (define num i = 1; i <= 3; i = i + 1) {
        emit(i); // prints loop counter value
    }

}`,
  },
  {
    id: 'hello-world',
    fileName: 'hello_world.cyra',
    title: 'Hello World',
    category: 'Core',
    description: 'Minimal CYRA module with emit() output.',
    code: `// CYRA Hello World (Inspired by C++)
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
    description: 'Demonstrates operator precedence and constant folding.',
    code: `// CYRA Arithmetic Demo (Inspired by C++)
module ArithmeticDemo {
    // num = C++ int, dec = C++ double
    define num a = 10;
    define num b = 20;
    define num folded = 10 * 2 + 5;
    define num sum = a + b;
    define num diff = b - a;
    define num prod = a * b;
    define dec ratio = 15.5 / 2.5;

    emit(folded); // prints the value (like C++ std::cout)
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
    description: 'All four CYRA primitive data types (num, dec, text, bool).',
    code: `// CYRA Primitive Data Types (Inspired by C++)
module VariablesDemo {
    define num count = 42;      // num = C++ int
    define dec pi = 3.14159;    // dec = C++ double
    define text lang = "CYRA";  // text = C++ std::string
    define bool active = true;  // bool = C++ bool

    count += 8;                 // compound assignment (same as C++ +=)
    emit(lang);                 // prints lang (like C++ std::cout)
    emit(count);                // prints count
    emit(pi);                   // prints pi
    emit(active);               // prints active
}`,
  },
  {
    id: 'conditionals',
    fileName: 'conditionals.cyra',
    title: 'Conditional Statements',
    category: 'Control Flow',
    description: 'Uses guard and fallback branching.',
    code: `// CYRA Conditional Branching (Inspired by C++ if / else)
module Decision {
    define num age = 20; // num = C++ int

    // guard = C++ if
    guard (age >= 18) {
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
    fileName: 'while_loop.cyra',
    title: 'While Loop',
    category: 'Control Flow',
    description: 'Condition-controlled loop with increment.',
    code: `// CYRA While Loop (Inspired by C++ while)
module WhileExample {
    define num i = 1; // num = C++ int

    while (i <= 5) {
        emit(i);    // prints current value of i (like C++ std::cout)
        i = i + 1;
    }
}`,
  },
  {
    id: 'for-loop',
    fileName: 'for_loop.cyra',
    title: 'For Loop',
    category: 'Control Flow',
    description: 'Counter-controlled for loop.',
    code: `// CYRA For Loop (Inspired by C++ for)
module ForExample {
    for (define num i = 0; i < 5; i = i + 1) {
        emit(i); // prints loop variable i (like C++ std::cout)
    }
}`,
  },
  {
    id: 'nested-loops',
    fileName: 'nested_loops.cyra',
    title: 'Nested Loops',
    category: 'Control Flow',
    description: 'Nested for and while loops with scoped variables.',
    code: `// CYRA Nested Loops (Inspired by C++ for / while + ++ operator)
module NestedLoops {
    for (define num row = 1; row <= 3; row++) {
        define num col = 1;
        while (col <= 2) {
            emit(row * 10 + col); // prints computed value (like C++ std::cout)
            col++;
        }
    }
}`,
  },
  {
    id: 'functions',
    fileName: 'functions.cyra',
    title: 'User-Defined Functions',
    category: 'Functions & Types',
    description: 'Defines and calls a typed function with give().',
    code: `// CYRA Functions (Inspired by C++ typed functions and return)
module Calculator {
    // define num add(...) = C++ int add(int a, int b)
    define num add(num a, num b) {
        give(a + b); // give() returns the value (like C++ return)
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
    description: 'Uses text variables, length(), and toText().',
    code: `// CYRA String Operations (Inspired by C++ std::string)
module StringOps {
    define text name = "CYRA";                     // text = C++ std::string
    define num len = length(name);                 // length() = C++ .length()
    define text msg = "Length is: " + toText(len); // toText() = C++ std::to_string()

    emit(name); // prints name (like C++ std::cout)
    emit(msg);  // prints message
}`,
  },
  {
    id: 'booleans',
    fileName: 'booleans.cyra',
    title: 'Boolean Operations',
    category: 'Functions & Types',
    description: 'Logical &&, ||, ! and relational expressions.',
    code: `// CYRA Boolean Logic (Inspired by C++ bool & logical operators &&, ||)
module BooleanLogic {
    define bool hasId = true;
    define bool hasTicket = false;
    define num score = 92;

    // guard / fallback = C++ if / else
    guard (hasId && (score >= 80 || hasTicket)) {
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
    description: 'Triggers DFA error state qERR on invalid symbols & strings.',
    code: `// Lexical Error Demo (invalid symbol $, unterminated string, malformed decimal)
module LexicalErrorDemo {
    define num price = 99$;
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
    guard (x > 5) {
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
