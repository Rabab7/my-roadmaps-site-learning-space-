// ============================================
// 1. LEARNING CURRICULUM
// Add or edit lessons and resources from here.
// ============================================

const subjects = [
  {
    id: "js",
    name: "JavaScript",
    icon: "🟨",
    description: "Master JavaScript from fundamentals to advanced concepts.",
    levels: [
      {
        id: "js1",
        name: "Level 1 — Fundamentals",
        description: "Build a strong JavaScript foundation.",
        lessons: [
          lesson(
            "js1-1",
            "Variables: let, const and var",
            "Understand variable declarations, reassignment and scope.",
            resources(
              "https://www.youtube.com/results?search_query=شرح+javascript+variables+بالعربي",
              "https://www.youtube.com/results?search_query=javascript+variables+tutorial",
              "https://www.w3schools.com/js/js_variables.asp",
              "https://javascript.info/variables",
              "https://www.youtube.com/results?search_query=javascript+variables+visual+explained",
              "https://www.freecodecamp.org/news/javascript-variables-beginners-guide/",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js1-2",
            "Data Types & Type Conversion",
            "Primitive types, typeof, coercion, truthy and falsy values.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+data+types+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+data+types+type+conversion",
              "https://www.w3schools.com/js/js_datatypes.asp",
              "https://javascript.info/types",
              "https://www.youtube.com/results?search_query=javascript+type+coercion+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Data_structures",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
          lesson(
            "js1-3",
            "Operators",
            "Arithmetic, comparison, logical, nullish coalescing and optional chaining.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+operators+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+operators+tutorial",
              "https://www.w3schools.com/js/js_operators.asp",
              "https://javascript.info/operators",
              "https://www.youtube.com/results?search_query=javascript+logical+operators+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Expressions_and_operators",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js1-4",
            "Conditions",
            "if, else, else if, switch and ternary operator.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+conditions+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+conditionals+tutorial",
              "https://www.w3schools.com/js/js_if_else.asp",
              "https://javascript.info/ifelse",
              "https://www.youtube.com/results?search_query=javascript+conditionals+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Control_flow_and_error_handling",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
          lesson(
            "js1-5",
            "Loops",
            "for, while, do...while, break and continue.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+loops+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+loops+for+while+tutorial",
              "https://www.w3schools.com/js/js_loop_for.asp",
              "https://javascript.info/while-for",
              "https://www.youtube.com/results?search_query=javascript+loops+visualization",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Loops_and_iteration",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js1-6",
            "Functions",
            "Declarations, expressions, arrow functions, parameters and return.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+functions+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+functions+complete+tutorial",
              "https://www.w3schools.com/js/js_functions.asp",
              "https://javascript.info/function-basics",
              "https://www.youtube.com/results?search_query=javascript+functions+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
        ],
      },
      {
        id: "js2",
        name: "Level 2 — Core JavaScript",
        description: "Essential skills for real projects and problem solving.",
        lessons: [
          lesson(
            "js2-1",
            "Arrays",
            "Array creation, indexing, iteration and common methods.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+arrays+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+arrays+complete+tutorial",
              "https://www.w3schools.com/js/js_arrays.asp",
              "https://javascript.info/array",
              "https://visualgo.net/en/array",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js2-2",
            "Objects",
            "Properties, methods, references, object iteration and nested objects.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+objects+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+objects+tutorial",
              "https://www.w3schools.com/js/js_objects.asp",
              "https://javascript.info/object",
              "https://www.youtube.com/results?search_query=javascript+objects+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Working_with_objects",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
          lesson(
            "js2-3",
            "Strings & String Methods",
            "String indexing, searching, slicing and manipulation.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+strings+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+string+methods+tutorial",
              "https://www.w3schools.com/js/js_string_methods.asp",
              "https://javascript.info/string",
              "https://www.youtube.com/results?search_query=javascript+string+methods+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String",
            ),
            practice(
              "https://www.w3schools.com/js/exercise_js.asp",
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js2-4",
            "Array Methods",
            "map, filter, reduce, find, some, every, forEach and sort.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+array+methods+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+map+filter+reduce+tutorial",
              "https://www.w3schools.com/js/js_array_methods.asp",
              "https://javascript.info/array-methods",
              "https://www.youtube.com/results?search_query=javascript+map+filter+reduce+visualization",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array",
            ),
            practice(
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
          lesson(
            "js2-5",
            "Destructuring, Spread & Rest",
            "Modern syntax for arrays, objects and function parameters.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+destructuring+spread+rest+عربي",
              "https://www.youtube.com/results?search_query=javascript+destructuring+spread+rest+tutorial",
              "https://www.w3schools.com/react/react_es6_spread.asp",
              "https://javascript.info/destructuring-assignment",
              "https://www.youtube.com/results?search_query=javascript+spread+operator+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Spread_syntax",
            ),
            practice(
              "https://www.codewars.com/",
              "https://exercism.org/tracks/javascript",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "js2-6",
            "Set, Map & References",
            "Unique collections, key-value collections, shallow copies and deep copies.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+map+set+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+map+set+weakmap+tutorial",
              "https://www.w3schools.com/js/js_object_maps.asp",
              "https://javascript.info/map-set",
              "https://visualgo.net/en/hashtable",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map",
            ),
            practice(
              "https://www.codewars.com/",
              "https://leetcode.com/problemset/",
              "https://exercism.org/tracks/javascript",
            ),
          ),
        ],
      },
      {
        id: "js3",
        name: "Level 3 — Intermediate JavaScript",
        description: "Understand how JavaScript works behind the scenes.",
        lessons: [
          lesson(
            "js3-1",
            "Execution Context & Call Stack",
            "How JavaScript executes code and manages function calls.",
            resources(
              "https://www.youtube.com/results?search_query=execution+context+call+stack+javascript+عربي",
              "https://www.youtube.com/results?search_query=javascript+execution+context+call+stack",
              "https://www.w3schools.com/js/js_function_call.asp",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model",
              "https://www.youtube.com/results?search_query=javascript+call+stack+visualization",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model",
            ),
          ),
          lesson(
            "js3-2",
            "Scope, Hoisting & Closures",
            "Lexical scope, block scope, TDZ and closures.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+scope+hoisting+closures+عربي",
              "https://www.youtube.com/results?search_query=javascript+closures+hoisting+scope",
              "https://www.w3schools.com/js/js_hoisting.asp",
              "https://javascript.info/closure",
              "https://www.youtube.com/results?search_query=javascript+closures+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures",
            ),
          ),
          lesson(
            "js3-3",
            "this, call, apply & bind",
            "Understand this in different invocation contexts.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+this+call+apply+bind+عربي",
              "https://www.youtube.com/results?search_query=javascript+this+call+apply+bind",
              "https://www.w3schools.com/js/js_this.asp",
              "https://javascript.info/object-methods",
              "https://www.youtube.com/results?search_query=javascript+this+keyword+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this",
            ),
          ),
          lesson(
            "js3-4",
            "Prototypes & Classes",
            "Prototype chain, constructors, inheritance and classes.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+prototype+classes+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+prototypes+classes+inheritance",
              "https://www.w3schools.com/js/js_classes.asp",
              "https://javascript.info/prototype-inheritance",
              "https://www.youtube.com/results?search_query=javascript+prototype+chain+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Inheritance_and_the_prototype_chain",
            ),
          ),
          lesson(
            "js3-5",
            "Modules",
            "Organize code with import and export.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+modules+import+export+عربي",
              "https://www.youtube.com/results?search_query=javascript+modules+import+export+tutorial",
              "https://www.w3schools.com/js/js_modules.asp",
              "https://javascript.info/modules-intro",
              "https://www.youtube.com/results?search_query=javascript+modules+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules",
            ),
          ),
          lesson(
            "js3-6",
            "Callbacks, Promises & Async/Await",
            "Asynchronous JavaScript and handling errors.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+promises+async+await+عربي",
              "https://www.youtube.com/results?search_query=javascript+promises+async+await+tutorial",
              "https://www.w3schools.com/js/js_promise.asp",
              "https://javascript.info/async",
              "https://www.youtube.com/results?search_query=javascript+promises+visualization",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises",
            ),
          ),
          lesson(
            "js3-7",
            "Event Loop",
            "Tasks, microtasks, browser APIs and asynchronous execution.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+event+loop+شرح+عربي",
              "https://www.youtube.com/results?search_query=javascript+event+loop+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop",
              "https://javascript.info/event-loop",
              "https://latentflip.com/loupe/",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop",
            ),
          ),
        ],
      },
      {
        id: "js4",
        name: "Level 4 — Advanced JavaScript",
        description: "Advanced language features and deeper concepts.",
        lessons: [
          lesson(
            "js4-1",
            "Higher-Order Functions",
            "Functions that accept or return other functions.",
            resources(
              "https://www.youtube.com/results?search_query=higher+order+functions+javascript+عربي",
              "https://www.youtube.com/results?search_query=javascript+higher+order+functions",
              "https://www.w3schools.com/js/js_function_definition.asp",
              "https://developer.mozilla.org/en-US/docs/Glossary/First-class_Function",
              "https://www.youtube.com/results?search_query=higher+order+functions+visual",
              "https://developer.mozilla.org/en-US/docs/Glossary/First-class_Function",
            ),
          ),
          lesson(
            "js4-2",
            "Iterators & Generators",
            "Iteration protocols, iterable objects, yield and generators.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+iterators+generators+عربي",
              "https://www.youtube.com/results?search_query=javascript+iterators+generators+tutorial",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Iterators_and_generators",
              "https://javascript.info/generators",
              "https://www.youtube.com/results?search_query=javascript+generators+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Iterators_and_generators",
            ),
          ),
          lesson(
            "js4-3",
            "WeakMap, WeakSet & Symbol",
            "Special collections, garbage collection and unique property keys.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+weakmap+weakset+symbol+عربي",
              "https://www.youtube.com/results?search_query=javascript+weakmap+weakset+symbol",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap",
              "https://javascript.info/weakmap-weakset",
              "https://www.youtube.com/results?search_query=javascript+weakmap+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Symbol",
            ),
          ),
          lesson(
            "js4-4",
            "Proxy, Reflect & Property Descriptors",
            "Intercept object operations and control property behavior.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+proxy+reflect+عربي",
              "https://www.youtube.com/results?search_query=javascript+proxy+reflect+property+descriptors",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Meta_programming",
              "https://javascript.info/proxy",
              "https://www.youtube.com/results?search_query=javascript+proxy+visual+explained",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/defineProperty",
            ),
          ),
          lesson(
            "js4-5",
            "Memory Management & Performance",
            "Garbage collection, memory leaks and performance optimization.",
            resources(
              "https://www.youtube.com/results?search_query=javascript+memory+management+عربي",
              "https://www.youtube.com/results?search_query=javascript+memory+management+performance",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Memory_management",
              "https://developer.chrome.com/docs/devtools/memory-problems",
              "https://www.youtube.com/results?search_query=javascript+memory+leaks+visual",
              "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Memory_management",
            ),
          ),
        ],
      },
    ],
  },

  {
    id: "ts",
    name: "TypeScript",
    icon: "🔷",
    description: "Learn TypeScript and write safer, scalable applications.",
    levels: [
      {
        id: "ts1",
        name: "Level 1 — Fundamentals & Basic Types",
        description: "Start with TypeScript syntax and type safety.",
        lessons: [
          lesson(
            "ts1-1",
            "Introduction & Setup",
            "TypeScript, compiler, tsconfig and TypeScript Playground.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+شرح+عربي+للمبتدئين",
              "https://www.youtube.com/results?search_query=typescript+full+course+beginner",
              "https://www.w3schools.com/typescript/",
              "https://www.typescriptlang.org/docs/handbook/intro.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/",
            ),
          ),
          lesson(
            "ts1-2",
            "Basic Types",
            "string, number, boolean, arrays, any, unknown, void and never.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+data+types+عربي",
              "https://www.youtube.com/results?search_query=typescript+basic+types+tutorial",
              "https://www.w3schools.com/typescript/typescript_types.php",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
            ),
          ),
          lesson(
            "ts1-3",
            "Type Inference & Annotations",
            "How TypeScript infers and checks types.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+type+inference+عربي",
              "https://www.youtube.com/results?search_query=typescript+type+inference+annotations",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
              "https://www.typescriptlang.org/docs/handbook/type-inference.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/type-inference.html",
            ),
          ),
          lesson(
            "ts1-4",
            "Functions & Function Types",
            "Typed parameters, return types and optional parameters.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+functions+عربي",
              "https://www.youtube.com/results?search_query=typescript+functions+tutorial",
              "https://www.typescriptlang.org/docs/handbook/2/functions.html",
              "https://www.typescriptlang.org/docs/handbook/2/functions.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/functions.html",
            ),
          ),
          lesson(
            "ts1-5",
            "Union, Literal & Type Aliases",
            "Create reusable and flexible types.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+union+types+عربي",
              "https://www.youtube.com/results?search_query=typescript+union+literal+types",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
            ),
          ),
        ],
      },
      {
        id: "ts2",
        name: "Level 2 — Objects, Interfaces & OOP",
        description: "Model real application data and structures.",
        lessons: [
          lesson(
            "ts2-1",
            "Objects & Interfaces",
            "Define object shapes and reusable contracts.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+interface+عربي",
              "https://www.youtube.com/results?search_query=typescript+interfaces+objects",
              "https://www.typescriptlang.org/docs/handbook/2/objects.html",
              "https://www.typescriptlang.org/docs/handbook/2/objects.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/objects.html",
            ),
          ),
          lesson(
            "ts2-2",
            "Classes & Access Modifiers",
            "Classes, constructors, public, private, protected and readonly.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+classes+عربي",
              "https://www.youtube.com/results?search_query=typescript+classes+access+modifiers",
              "https://www.typescriptlang.org/docs/handbook/2/classes.html",
              "https://www.typescriptlang.org/docs/handbook/2/classes.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/classes.html",
            ),
          ),
          lesson(
            "ts2-3",
            "Generics",
            "Reusable functions, interfaces and generic constraints.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+generics+عربي",
              "https://www.youtube.com/results?search_query=typescript+generics+tutorial",
              "https://www.typescriptlang.org/docs/handbook/2/generics.html",
              "https://www.typescriptlang.org/docs/handbook/2/generics.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/generics.html",
            ),
          ),
          lesson(
            "ts2-4",
            "Enums, Tuples & Type Narrowing",
            "Special types and narrowing techniques.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+enums+tuples+عربي",
              "https://www.youtube.com/results?search_query=typescript+enums+tuples+narrowing",
              "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
              "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
            ),
          ),
        ],
      },
      {
        id: "ts3",
        name: "Level 3 — Advanced Types",
        description: "Build advanced type systems.",
        lessons: [
          lesson(
            "ts3-1",
            "Utility Types",
            "Partial, Pick, Omit, Record, ReturnType and more.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+utility+types+عربي",
              "https://www.youtube.com/results?search_query=typescript+utility+types",
              "https://www.typescriptlang.org/docs/handbook/utility-types.html",
              "https://www.typescriptlang.org/docs/handbook/utility-types.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/utility-types.html",
            ),
          ),
          lesson(
            "ts3-2",
            "Conditional & Mapped Types",
            "Create types based on other types.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+conditional+mapped+types+عربي",
              "https://www.youtube.com/results?search_query=typescript+conditional+mapped+types",
              "https://www.typescriptlang.org/docs/handbook/2/conditional-types.html",
              "https://www.typescriptlang.org/docs/handbook/2/mapped-types.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/2/conditional-types.html",
            ),
          ),
          lesson(
            "ts3-3",
            "Modules & Namespaces",
            "Organize TypeScript projects.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+modules+عربي",
              "https://www.youtube.com/results?search_query=typescript+modules+namespaces",
              "https://www.typescriptlang.org/docs/handbook/modules.html",
              "https://www.typescriptlang.org/docs/handbook/namespaces.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/modules.html",
            ),
          ),
        ],
      },
      {
        id: "ts4",
        name: "Level 4 — Tooling & Advanced Concepts",
        description: "Prepare for professional TypeScript development.",
        lessons: [
          lesson(
            "ts4-1",
            "Decorators",
            "Understand decorators and their TypeScript use cases.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+decorators+عربي",
              "https://www.youtube.com/results?search_query=typescript+decorators+tutorial",
              "https://www.typescriptlang.org/docs/handbook/decorators.html",
              "https://www.typescriptlang.org/docs/handbook/decorators.html",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/docs/handbook/decorators.html",
            ),
          ),
          lesson(
            "ts4-2",
            "Compiler & tsconfig",
            "Strict mode, compiler options and project setup.",
            resources(
              "https://www.youtube.com/results?search_query=typescript+tsconfig+عربي",
              "https://www.youtube.com/results?search_query=typescript+tsconfig+compiler+options",
              "https://www.typescriptlang.org/tsconfig/",
              "https://www.typescriptlang.org/tsconfig/",
              "https://www.typescriptlang.org/play",
              "https://www.typescriptlang.org/tsconfig/",
            ),
          ),
        ],
      },
    ],
  },

  {
    id: "ds",
    name: "Data Structures",
    icon: "🧱",
    description: "Learn how data is stored, organized and accessed.",
    levels: [
      {
        id: "ds1",
        name: "Level 1 — Foundations",
        description: "Understand complexity and basic structures.",
        lessons: [
          lesson(
            "ds1-1",
            "Time & Space Complexity — Big O",
            "Analyze how time and memory grow with input size.",
            resources(
              "https://www.youtube.com/results?search_query=big+o+notation+شرح+عربي",
              "https://www.youtube.com/results?search_query=big+o+notation+beginner+tutorial",
              "https://www.bigocheatsheet.com/",
              "https://www.geeksforgeeks.org/analysis-of-algorithms-set-1-asymptotic-analysis/",
              "https://visualgo.net/en",
              "https://www.freecodecamp.org/news/big-o-cheat-sheet-time-complexity-chart/",
            ),
          ),
          lesson(
            "ds1-2",
            "Arrays",
            "Array operations, traversal, insertion, deletion and access.",
            resources(
              "https://www.youtube.com/results?search_query=data+structure+arrays+شرح+عربي",
              "https://www.youtube.com/results?search_query=array+data+structure+explained",
              "https://www.geeksforgeeks.org/array-data-structure/",
              "https://www.programiz.com/dsa/array",
              "https://visualgo.net/en/array",
              "https://www.geeksforgeeks.org/array-data-structure/",
            ),
          ),
          lesson(
            "ds1-3",
            "Strings",
            "String representation and common operations.",
            resources(
              "https://www.youtube.com/results?search_query=data+structures+strings+عربي",
              "https://www.youtube.com/results?search_query=string+data+structure+tutorial",
              "https://www.geeksforgeeks.org/string-data-structure/",
              "https://www.programiz.com/dsa/string",
              "https://visualgo.net/en",
              "https://www.geeksforgeeks.org/string-data-structure/",
            ),
          ),
        ],
      },
      {
        id: "ds2",
        name: "Level 2 — Essential Structures",
        description: "Core structures used in everyday problem solving.",
        lessons: [
          lesson(
            "ds2-1",
            "Linked Lists",
            "Singly, doubly and circular linked lists.",
            resources(
              "https://www.youtube.com/results?search_query=linked+list+شرح+عربي",
              "https://www.youtube.com/results?search_query=linked+list+data+structure+tutorial",
              "https://www.geeksforgeeks.org/data-structures/linked-list/",
              "https://www.programiz.com/dsa/linked-list",
              "https://visualgo.net/en/list",
              "https://www.geeksforgeeks.org/data-structures/linked-list/",
            ),
          ),
          lesson(
            "ds2-2",
            "Stacks",
            "LIFO, push, pop and stack applications.",
            resources(
              "https://www.youtube.com/results?search_query=stack+data+structure+شرح+عربي",
              "https://www.youtube.com/results?search_query=stack+data+structure+tutorial",
              "https://www.geeksforgeeks.org/stack-data-structure/",
              "https://www.programiz.com/dsa/stack",
              "https://visualgo.net/en/list",
              "https://www.geeksforgeeks.org/stack-data-structure/",
            ),
          ),
          lesson(
            "ds2-3",
            "Queues",
            "FIFO, enqueue, dequeue and queue variations.",
            resources(
              "https://www.youtube.com/results?search_query=queue+data+structure+شرح+عربي",
              "https://www.youtube.com/results?search_query=queue+data+structure+tutorial",
              "https://www.geeksforgeeks.org/queue-data-structure/",
              "https://www.programiz.com/dsa/queue",
              "https://visualgo.net/en/list",
              "https://www.geeksforgeeks.org/queue-data-structure/",
            ),
          ),
          lesson(
            "ds2-4",
            "Hash Tables",
            "Hash functions, collisions and key-value storage.",
            resources(
              "https://www.youtube.com/results?search_query=hash+table+شرح+عربي",
              "https://www.youtube.com/results?search_query=hash+table+data+structure",
              "https://www.geeksforgeeks.org/hashing-data-structure/",
              "https://www.programiz.com/dsa/hash-table",
              "https://visualgo.net/en/hashtable",
              "https://www.geeksforgeeks.org/hashing-data-structure/",
            ),
          ),
        ],
      },
      {
        id: "ds3",
        name: "Level 3 — Non-Linear Structures",
        description: "Trees, heaps and hierarchical data.",
        lessons: [
          lesson(
            "ds3-1",
            "Recursion",
            "Base cases, recursive calls and call stack.",
            resources(
              "https://www.youtube.com/results?search_query=recursion+شرح+عربي",
              "https://www.youtube.com/results?search_query=recursion+programming+visual+explained",
              "https://www.geeksforgeeks.org/recursion/",
              "https://javascript.info/recursion",
              "https://recursion.vercel.app/",
              "https://www.geeksforgeeks.org/recursion/",
            ),
          ),
          lesson(
            "ds3-2",
            "Trees & Binary Trees",
            "Nodes, edges, roots, leaves and tree traversal.",
            resources(
              "https://www.youtube.com/results?search_query=binary+tree+شرح+عربي",
              "https://www.youtube.com/results?search_query=binary+tree+data+structure+tutorial",
              "https://www.geeksforgeeks.org/binary-tree-data-structure/",
              "https://www.programiz.com/dsa/binary-tree",
              "https://visualgo.net/en/bst",
              "https://www.geeksforgeeks.org/binary-tree-data-structure/",
            ),
          ),
          lesson(
            "ds3-3",
            "Binary Search Trees",
            "Insertion, search, deletion and traversal.",
            resources(
              "https://www.youtube.com/results?search_query=binary+search+tree+شرح+عربي",
              "https://www.youtube.com/results?search_query=binary+search+tree+tutorial",
              "https://www.geeksforgeeks.org/binary-search-tree-data-structure/",
              "https://www.programiz.com/dsa/binary-search-tree",
              "https://visualgo.net/en/bst",
              "https://www.geeksforgeeks.org/binary-search-tree-data-structure/",
            ),
          ),
          lesson(
            "ds3-4",
            "Heaps & Priority Queues",
            "Min heap, max heap and priority queue operations.",
            resources(
              "https://www.youtube.com/results?search_query=heap+priority+queue+شرح+عربي",
              "https://www.youtube.com/results?search_query=heap+priority+queue+tutorial",
              "https://www.geeksforgeeks.org/heap-data-structure/",
              "https://www.programiz.com/dsa/heap-data-structure",
              "https://visualgo.net/en/heap",
              "https://www.geeksforgeeks.org/heap-data-structure/",
            ),
          ),
        ],
      },
      {
        id: "ds4",
        name: "Level 4 — Advanced Structures",
        description: "Structures used in advanced algorithms.",
        lessons: [
          lesson(
            "ds4-1",
            "Graphs",
            "Vertices, edges, directed and undirected graphs.",
            resources(
              "https://www.youtube.com/results?search_query=graph+data+structure+شرح+عربي",
              "https://www.youtube.com/results?search_query=graph+data+structure+tutorial",
              "https://www.geeksforgeeks.org/graph-data-structure-and-algorithms/",
              "https://www.programiz.com/dsa/graph",
              "https://visualgo.net/en/graphds",
              "https://www.geeksforgeeks.org/graph-data-structure-and-algorithms/",
            ),
          ),
          lesson(
            "ds4-2",
            "Tries",
            "Prefix trees and efficient string searching.",
            resources(
              "https://www.youtube.com/results?search_query=trie+data+structure+شرح+عربي",
              "https://www.youtube.com/results?search_query=trie+data+structure+tutorial",
              "https://www.geeksforgeeks.org/trie-insert-and-search/",
              "https://www.programiz.com/dsa/trie",
              "https://www.youtube.com/results?search_query=trie+data+structure+visualization",
              "https://www.geeksforgeeks.org/trie-insert-and-search/",
            ),
          ),
          lesson(
            "ds4-3",
            "Disjoint Set Union",
            "Union-Find, path compression and union by rank.",
            resources(
              "https://www.youtube.com/results?search_query=disjoint+set+union+شرح+عربي",
              "https://www.youtube.com/results?search_query=disjoint+set+union+find+tutorial",
              "https://www.geeksforgeeks.org/introduction-to-disjoint-set-data-structure-or-union-find-algorithm/",
              "https://cp-algorithms.com/data_structures/disjoint_set_union.html",
              "https://www.youtube.com/results?search_query=union+find+visualization",
              "https://cp-algorithms.com/data_structures/disjoint_set_union.html",
            ),
          ),
        ],
      },
    ],
  },

  {
    id: "alg",
    name: "Algorithms",
    icon: "⚙️",
    description: "Understand algorithmic strategies and how to analyze them.",
    levels: [
      {
        id: "alg1",
        name: "Level 1 — Basic Algorithms",
        description: "Start with searching, sorting and complexity.",
        lessons: [
          lesson(
            "alg1-1",
            "Linear Search",
            "Search by checking elements one by one.",
            resources(
              "https://www.youtube.com/results?search_query=linear+search+شرح+عربي",
              "https://www.youtube.com/results?search_query=linear+search+algorithm+tutorial",
              "https://www.geeksforgeeks.org/linear-search/",
              "https://www.programiz.com/dsa/linear-search",
              "https://visualgo.net/en/sorting",
              "https://www.geeksforgeeks.org/linear-search/",
            ),
          ),
          lesson(
            "alg1-2",
            "Binary Search",
            "Search efficiently in sorted data.",
            resources(
              "https://www.youtube.com/results?search_query=binary+search+شرح+عربي",
              "https://www.youtube.com/results?search_query=binary+search+algorithm+tutorial",
              "https://www.geeksforgeeks.org/binary-search/",
              "https://www.programiz.com/dsa/binary-search",
              "https://visualgo.net/en/sorting",
              "https://www.geeksforgeeks.org/binary-search/",
            ),
          ),
          lesson(
            "alg1-3",
            "Bubble, Selection & Insertion Sort",
            "Understand basic sorting algorithms.",
            resources(
              "https://www.youtube.com/results?search_query=sorting+algorithms+شرح+عربي",
              "https://www.youtube.com/results?search_query=bubble+selection+insertion+sort",
              "https://www.geeksforgeeks.org/sorting-algorithms/",
              "https://www.programiz.com/dsa/sorting-algorithm",
              "https://visualgo.net/en/sorting",
              "https://www.geeksforgeeks.org/sorting-algorithms/",
            ),
          ),
          lesson(
            "alg1-4",
            "Merge Sort & Quick Sort",
            "Divide-and-conquer sorting algorithms.",
            resources(
              "https://www.youtube.com/results?search_query=merge+sort+quick+sort+شرح+عربي",
              "https://www.youtube.com/results?search_query=merge+sort+quick+sort+tutorial",
              "https://www.geeksforgeeks.org/merge-sort/",
              "https://www.programiz.com/dsa/merge-sort",
              "https://visualgo.net/en/sorting",
              "https://www.geeksforgeeks.org/quick-sort/",
            ),
          ),
        ],
      },
      {
        id: "alg2",
        name: "Level 2 — Problem-Solving Patterns",
        description: "Learn reusable strategies for common problems.",
        lessons: [
          lesson(
            "alg2-1",
            "Two Pointers",
            "Solve array and string problems with two indices.",
            resources(
              "https://www.youtube.com/results?search_query=two+pointers+شرح+عربي",
              "https://www.youtube.com/results?search_query=two+pointers+pattern+tutorial",
              "https://www.geeksforgeeks.org/two-pointers-technique/",
              "https://www.geeksforgeeks.org/two-pointers-technique/",
              "https://www.youtube.com/results?search_query=two+pointers+visualization",
              "https://www.geeksforgeeks.org/two-pointers-technique/",
            ),
          ),
          lesson(
            "alg2-2",
            "Sliding Window",
            "Solve contiguous subarray and substring problems.",
            resources(
              "https://www.youtube.com/results?search_query=sliding+window+شرح+عربي",
              "https://www.youtube.com/results?search_query=sliding+window+algorithm+tutorial",
              "https://www.geeksforgeeks.org/window-sliding-technique/",
              "https://www.geeksforgeeks.org/window-sliding-technique/",
              "https://www.youtube.com/results?search_query=sliding+window+visual+explained",
              "https://www.geeksforgeeks.org/window-sliding-technique/",
            ),
          ),
          lesson(
            "alg2-3",
            "Prefix Sum",
            "Precompute cumulative sums for range queries.",
            resources(
              "https://www.youtube.com/results?search_query=prefix+sum+شرح+عربي",
              "https://www.youtube.com/results?search_query=prefix+sum+algorithm+tutorial",
              "https://www.geeksforgeeks.org/prefix-sum-array-implementation-applications-competitive-programming/",
              "https://www.geeksforgeeks.org/prefix-sum-array-implementation-applications-competitive-programming/",
              "https://www.youtube.com/results?search_query=prefix+sum+visualization",
              "https://www.geeksforgeeks.org/prefix-sum-array-implementation-applications-competitive-programming/",
            ),
          ),
          lesson(
            "alg2-4",
            "Recursion & Backtracking",
            "Explore decision trees and undoing choices.",
            resources(
              "https://www.youtube.com/results?search_query=backtracking+شرح+عربي",
              "https://www.youtube.com/results?search_query=recursion+backtracking+algorithm+tutorial",
              "https://www.geeksforgeeks.org/backtracking-algorithms/",
              "https://www.programiz.com/dsa/backtracking-algorithm",
              "https://www.youtube.com/results?search_query=backtracking+visualization",
              "https://www.geeksforgeeks.org/backtracking-algorithms/",
            ),
          ),
        ],
      },
      {
        id: "alg3",
        name: "Level 3 — Advanced Algorithms",
        description: "Explore graph algorithms and optimization.",
        lessons: [
          lesson(
            "alg3-1",
            "BFS & DFS",
            "Traverse graphs and trees using breadth-first and depth-first search.",
            resources(
              "https://www.youtube.com/results?search_query=bfs+dfs+شرح+عربي",
              "https://www.youtube.com/results?search_query=bfs+dfs+graph+algorithms",
              "https://www.geeksforgeeks.org/breadth-first-search-or-bfs-for-a-graph/",
              "https://www.programiz.com/dsa/graph-bfs",
              "https://visualgo.net/en/dfsbfs",
              "https://www.geeksforgeeks.org/depth-first-search-or-dfs-for-a-graph/",
            ),
          ),
          lesson(
            "alg3-2",
            "Greedy Algorithms",
            "Make locally optimal choices and understand limitations.",
            resources(
              "https://www.youtube.com/results?search_query=greedy+algorithm+شرح+عربي",
              "https://www.youtube.com/results?search_query=greedy+algorithm+tutorial",
              "https://www.geeksforgeeks.org/greedy-algorithms/",
              "https://www.programiz.com/dsa/greedy-algorithm",
              "https://www.youtube.com/results?search_query=greedy+algorithm+visualization",
              "https://www.geeksforgeeks.org/greedy-algorithms/",
            ),
          ),
          lesson(
            "alg3-3",
            "Dynamic Programming",
            "Memoization, tabulation and overlapping subproblems.",
            resources(
              "https://www.youtube.com/results?search_query=dynamic+programming+شرح+عربي",
              "https://www.youtube.com/results?search_query=dynamic+programming+beginner+tutorial",
              "https://www.geeksforgeeks.org/dynamic-programming/",
              "https://www.programiz.com/dsa/dynamic-programming",
              "https://www.youtube.com/results?search_query=dynamic+programming+visualization",
              "https://www.geeksforgeeks.org/dynamic-programming/",
            ),
          ),
          lesson(
            "alg3-4",
            "Shortest Paths & Topological Sort",
            "Dijkstra, shortest path ideas and dependency ordering.",
            resources(
              "https://www.youtube.com/results?search_query=dijkstra+topological+sort+شرح+عربي",
              "https://www.youtube.com/results?search_query=dijkstra+topological+sort+tutorial",
              "https://www.geeksforgeeks.org/dijkstras-shortest-path-algorithm-greedy-algo-7/",
              "https://cp-algorithms.com/graph/dijkstra.html",
              "https://visualgo.net/en/sssp",
              "https://cp-algorithms.com/graph/topological-sort.html",
            ),
          ),
        ],
      },
    ],
  },
  {
    id: "ps",
    name: "Problem Solving",
    icon: "🧠",
    description:
      "Develop your thinking, analysis and coding problem-solving skills.",
    levels: [
      {
        id: "ps1",
        name: "Level 1 — Thinking Foundations",
        description: "Learn how to understand and break down problems.",
        lessons: [
          lesson(
            "ps1-1",
            "Understand the Problem",
            "Identify inputs, outputs, constraints and requirements.",
            resources(
              "https://www.youtube.com/results?search_query=problem+solving+programming+عربي",
              "https://www.youtube.com/results?search_query=how+to+approach+coding+problems",
              "https://www.freecodecamp.org/news/how-to-solve-coding-problems/",
              "https://www.freecodecamp.org/news/how-to-solve-coding-problems/",
              "https://www.youtube.com/results?search_query=problem+solving+visual+steps",
              "https://www.freecodecamp.org/news/how-to-solve-coding-problems/",
            ),
          ),
          lesson(
            "ps1-2",
            "Pseudocode & Flowcharts",
            "Plan a solution before writing code.",
            resources(
              "https://www.youtube.com/results?search_query=pseudocode+flowchart+شرح+عربي",
              "https://www.youtube.com/results?search_query=pseudocode+flowchart+programming",
              "https://www.geeksforgeeks.org/flowchart/",
              "https://www.programiz.com/article/flowchart-programming",
              "https://app.diagrams.net/",
              "https://www.geeksforgeeks.org/flowchart/",
            ),
          ),
          lesson(
            "ps1-3",
            "Edge Cases & Testing",
            "Test empty inputs, boundaries and unexpected values.",
            resources(
              "https://www.youtube.com/results?search_query=testing+edge+cases+problem+solving+عربي",
              "https://www.youtube.com/results?search_query=how+to+test+coding+solutions+edge+cases",
              "https://www.geeksforgeeks.org/software-testing-basics/",
              "https://www.freecodecamp.org/news/how-to-test-code/",
              "https://www.youtube.com/results?search_query=edge+cases+programming+visual",
              "https://www.geeksforgeeks.org/software-testing-basics/",
            ),
          ),
        ],
      },
      {
        id: "ps2",
        name: "Level 2 — Beginner Practice",
        description: "Build confidence with common beginner problems.",
        lessons: [
          lesson(
            "ps2-1",
            "Number & Math Problems",
            "Even/odd, prime numbers, factorial, digits and divisibility.",
            resources(
              "https://www.youtube.com/results?search_query=beginner+math+programming+problems+عربي",
              "https://www.youtube.com/results?search_query=beginner+math+coding+problems",
              "https://www.w3resource.com/javascript-exercises/",
              "https://www.hackerrank.com/domains/algorithms",
              "https://www.youtube.com/results?search_query=math+programming+visualization",
              "https://www.codewars.com/",
            ),
          ),
          lesson(
            "ps2-2",
            "Array & String Problems",
            "Reverse, search, count, compare and transform.",
            resources(
              "https://www.youtube.com/results?search_query=array+string+problem+solving+عربي",
              "https://www.youtube.com/results?search_query=beginner+array+string+coding+problems",
              "https://www.w3resource.com/javascript-exercises/",
              "https://leetcode.com/problemset/",
              "https://visualgo.net/en/array",
              "https://leetcode.com/problemset/",
            ),
          ),
          lesson(
            "ps2-3",
            "Frequency Counting & Duplicates",
            "Use objects, maps and sets to count occurrences.",
            resources(
              "https://www.youtube.com/results?search_query=frequency+counter+javascript+عربي",
              "https://www.youtube.com/results?search_query=frequency+counter+coding+problems",
              "https://www.geeksforgeeks.org/frequency-counting/",
              "https://www.geeksforgeeks.org/problems/most-frequent-element-in-an-array/1",
              "https://www.youtube.com/results?search_query=frequency+counter+visual+explained",
              "https://leetcode.com/problemset/",
            ),
          ),
        ],
      },
      {
        id: "ps3",
        name: "Level 3 — Patterns & Interview Problems",
        description: "Apply data structures and algorithms to real challenges.",
        lessons: [
          lesson(
            "ps3-1",
            "Two Sum & Hash Map Problems",
            "Practice lookup optimization with hash maps.",
            resources(
              "https://www.youtube.com/results?search_query=two+sum+problem+شرح+عربي",
              "https://www.youtube.com/results?search_query=two+sum+leetcode+explained",
              "https://leetcode.com/problems/two-sum/",
              "https://neetcode.io/solutions/two-sum",
              "https://www.youtube.com/results?search_query=two+sum+visual+explanation",
              "https://leetcode.com/problems/two-sum/",
            ),
          ),
          lesson(
            "ps3-2",
            "Stack & Queue Problems",
            "Valid parentheses, next greater element and queue tasks.",
            resources(
              "https://www.youtube.com/results?search_query=stack+queue+problem+solving+عربي",
              "https://www.youtube.com/results?search_query=stack+queue+leetcode+problems",
              "https://leetcode.com/problems/valid-parentheses/",
              "https://neetcode.io/roadmap",
              "https://visualgo.net/en/list",
              "https://leetcode.com/problems/valid-parentheses/",
            ),
          ),
          lesson(
            "ps3-3",
            "Trees & Graph Problems",
            "Traversal, depth, connectivity and path problems.",
            resources(
              "https://www.youtube.com/results?search_query=tree+graph+problem+solving+عربي",
              "https://www.youtube.com/results?search_query=tree+graph+leetcode+problems",
              "https://leetcode.com/problemset/",
              "https://neetcode.io/roadmap",
              "https://visualgo.net/en/dfsbfs",
              "https://neetcode.io/roadmap",
            ),
          ),
          lesson(
            "ps3-4",
            "Dynamic Programming Problems",
            "Climbing stairs, coin change and common DP patterns.",
            resources(
              "https://www.youtube.com/results?search_query=dynamic+programming+problems+عربي",
              "https://www.youtube.com/results?search_query=dynamic+programming+leetcode+beginner",
              "https://leetcode.com/tag/dynamic-programming/",
              "https://neetcode.io/roadmap",
              "https://www.youtube.com/results?search_query=dynamic+programming+visualization",
              "https://leetcode.com/tag/dynamic-programming/",
            ),
          ),
        ],
      },
    ],
  },
];

// ============================================
// 2. RESOURCE HELPERS
// ============================================

function lesson(id, title, description, sourceData, exercises = []) {
  return {
    id,
    title,
    description,
    resources: sourceData,
    exercises,

    learningOutcomes: [
      `Explain the core idea behind ${title} in your own words.`,
      `Identify the important rules, operations, or steps involved.`,
      `Trace a small example manually and predict its result.`,
      `Apply ${title} in a practical code example.`,
      `Recognize common mistakes and explain how to avoid them.`,
    ],

    completionChecklist: [
      "I can explain the concept without reading the lesson.",
      "I can write a small example from scratch.",
      "I can trace the code and explain its output.",
      "I can solve at least one related exercise independently.",
    ],
  };
}

function resources(arVideo, enVideo, arArticle, enArticle, arVisual, enVisual) {
  return {
    videos: {
      ar: [arVideo],
      en: [enVideo],
    },
    articles: {
      ar: [arArticle],
      en: [enArticle],
    },
    visual: {
      ar: [arVisual],
      en: [enVisual],
    },
    other: {
      ar: [],
      en: [],
    },
  };
}

function practice(
  easy = "https://leetcode.com/problemset/",
  medium = "https://www.codewars.com/",
  hard = "https://neetcode.io/roadmap",
) {
  return [
    { level: "Easy", url: easy },
    { level: "Medium", url: medium },
    { level: "Hard / Challenge", url: hard },
  ];
}

// ============================================
// 3. LEARNING MILESTONES
// ============================================

const milestones = [
  {
    id: "start-dsa",
    title: "Ready to Start Data Structures & Algorithms",
    target: "js",
    required: [
      "js1-1",
      "js1-2",
      "js1-3",
      "js1-4",
      "js1-5",
      "js1-6",
      "js2-1",
      "js2-2",
      "js2-3",
      "js2-4",
      "js2-5",
      "js2-6",
    ],
    description:
      "Your JavaScript foundation is ready for structured DSA study.",
    prerequisites: [
      "JavaScript variables, types, operators, conditions, loops and functions.",
      "Arrays, objects, strings, array methods, destructuring, spread/rest, Set and Map.",
    ],
    readiness: [
      "Can write functions and use loops without copying examples.",
      "Can traverse, search and transform arrays and strings.",
      "Can use objects, Map and Set to organize data.",
    ],
    next: "Start Big O, arrays and strings in the Data Structures track. Solve a few beginner problems every week.",
    parallel: [
      "Continue JavaScript Intermediate topics gradually.",
      "Practice JavaScript problem solving alongside DSA.",
    ],
  },
  {
    id: "start-node",
    title: "Ready to Start Node.js",
    target: "js",
    required: [
      "js1-1",
      "js1-2",
      "js1-3",
      "js1-4",
      "js1-5",
      "js1-6",
      "js2-1",
      "js2-2",
      "js2-3",
      "js2-4",
      "js2-5",
      "js2-6",
      "js3-5",
      "js3-6",
      "js3-7",
    ],
    description:
      "You have the core JavaScript and asynchronous foundations needed to begin backend development.",
    prerequisites: [
      "Complete JavaScript Fundamentals and Core JavaScript.",
      "Understand ES Modules, callbacks, Promises, async/await and the Event Loop.",
    ],
    readiness: [
      "Can import and export functions between modules.",
      "Can call an asynchronous API and handle success and errors.",
      "Can explain the difference between synchronous and asynchronous execution.",
    ],
    next: "Begin Node.js, npm, built-in modules, the file system, HTTP and building a small REST API.",
    parallel: [
      "Keep studying advanced JavaScript when it supports your Node.js work.",
      "Continue DSA practice; you do not need to finish all advanced DSA first.",
    ],
  },
  {
    id: "node-ds",
    title: "Data Structures Foundations Completed",
    target: "ds",
    required: ["ds1-1", "ds1-2", "ds1-3", "ds2-1", "ds2-2", "ds2-3", "ds2-4"],
    description:
      "You have covered complexity and the essential linear data structures.",
    prerequisites: [
      "Big O basics, arrays and strings.",
      "Linked lists, stacks, queues and hash tables.",
    ],
    readiness: [
      "Can compare common operation costs using Big O.",
      "Can explain when to use a stack, queue or hash map.",
      "Can implement or trace basic operations for these structures.",
    ],
    next: "Continue with recursion, trees, binary search trees, heaps and graphs.",
    parallel: [
      "Practice array, string and hash map problems.",
      "Use JavaScript to implement each structure as a small exercise.",
    ],
  },
  {
    id: "node-alg",
    title: "Algorithm Foundations Completed",
    target: "alg",
    required: [
      "alg1-1",
      "alg1-2",
      "alg1-3",
      "alg1-4",
      "alg2-1",
      "alg2-2",
      "alg2-3",
    ],
    description:
      "You have covered essential searching, sorting and reusable problem-solving patterns.",
    prerequisites: [
      "Linear and binary search.",
      "Basic sorting, merge/quick sort, two pointers, sliding window and prefix sums.",
    ],
    readiness: [
      "Can choose linear or binary search based on the input.",
      "Can explain the basic idea and complexity of common sorting algorithms.",
      "Can recognize when two pointers, sliding window or prefix sums may help.",
    ],
    next: "Move to recursion/backtracking, graph traversal, greedy algorithms and dynamic programming.",
    parallel: [
      "Solve mixed problems instead of studying patterns only in isolation.",
      "Continue Node.js projects while practicing algorithms consistently.",
    ],
  },
];

// ============================================
// 4. LOCAL STORAGE
// ============================================

const STORAGE_KEY = "learningTracker_v2";

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return {};

    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved progress is not a valid object.");
    }

    return parsed;
  } catch (error) {
    console.error("Could not read saved learning progress:", error);

    // Preserve the original value for recovery; never silently erase it.
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (raw) {
        localStorage.setItem(`${STORAGE_KEY}_recovery`, raw);
      }
    } catch (backupError) {
      console.error("Could not create a recovery copy:", backupError);
    }

    return {};
  }
}

let state = loadSavedState();

function normalizeState() {
  for (const key of ["lessons", "resources", "exercises", "customResources"]) {
    if (
      !state[key] ||
      typeof state[key] !== "object" ||
      Array.isArray(state[key])
    ) {
      state[key] = {};
    }
  }

  if (state.theme !== "light" && state.theme !== "dark") {
    state.theme = "light";
  }
}

normalizeState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Could not save learning progress:", error);
    alert(
      "Your progress could not be saved. Check your browser storage space and permissions.",
    );
  }

  updateDashboard();

  if (currentSubject) {
    renderMilestones("subjectMilestones", currentSubject.id);
  }
}

function allLessons() {
  return subjects.flatMap((subject) =>
    subject.levels.flatMap((level) => level.lessons),
  );
}

function getLessonById(id) {
  return allLessons().find((item) => item.id === id);
}

// ============================================
// ADDITIONAL RESOURCES LIBRARY
// ============================================

function getOtherResourceSuggestions(item) {
  const subject = subjects.find((track) =>
    track.levels.some((level) =>
      level.lessons.some((lessonItem) => lessonItem.id === item.id),
    ),
  );

  const subjectId = subject?.id || "general";
  const topic = item.title;
  const query = encodeURIComponent(topic);

  const search = (site, term = topic) =>
    `https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${term}`)}`;

  const youtube = (term) =>
    `https://www.youtube.com/results?search_query=${encodeURIComponent(term)}`;

  const make = (
    id,
    title,
    source,
    url,
    type,
    language,
    description,
    isSearchResult = false,
  ) => ({
    id,
    title,
    source,
    url,
    type,
    language,
    description,
    isSearchResult,
  });

  const resources = [
    make(
      "extra-ar-video",
      `${topic} — Arabic Video Search`,
      "YouTube Search",
      youtube(`${topic} شرح بالعربي`),
      "Videos & Courses",
      "Arabic",
      "Search YouTube for Arabic explanations and lessons.",
      true,
    ),

    make(
      "extra-en-video",
      `${topic} — English Video Search`,
      "YouTube Search",
      youtube(`${topic} tutorial explanation`),
      "Videos & Courses",
      "English",
      "Search for English tutorials and full-course explanations.",
      true,
    ),

    make(
      "extra-ar-articles",
      `${topic} — Arabic Article Search`,
      "Google Search",
      `https://www.google.com/search?q=${encodeURIComponent(`${topic} شرح عربي مقال`)}`,
      "Articles & Tutorials",
      "Arabic",
      "Find Arabic written explanations and tutorials.",
      true,
    ),

    make(
      "extra-en-articles",
      `${topic} — English Article Search`,
      "Google Search",
      `https://www.google.com/search?q=${encodeURIComponent(`${topic} tutorial guide examples`)}`,
      "Articles & Tutorials",
      "English",
      "Find additional written guides and examples.",
      true,
    ),

    make(
      "extra-gfg",
      `${topic} — GeeksforGeeks Search`,
      "GeeksforGeeks Search",
      search("geeksforgeeks.org", topic),
      "Articles & Tutorials",
      "English",
      "Search detailed technical explanations and examples.",
      true,
    ),

    make(
      "extra-programiz",
      `${topic} — Programiz Search`,
      "Programiz Search",
      search("programiz.com", topic),
      "Articles & Tutorials",
      "English",
      "Search beginner-friendly tutorials and examples.",
      true,
    ),

    make(
      "extra-freecodecamp",
      `${topic} — freeCodeCamp Search`,
      "freeCodeCamp Search",
      search("freecodecamp.org", topic),
      "Articles & Tutorials",
      "English",
      "Search practical guides and tutorials.",
      true,
    ),

    make(
      "extra-interactive",
      `${topic} — Interactive Demo Search`,
      "Google Search",
      `https://www.google.com/search?q=${encodeURIComponent(`${topic} interactive visualization visualizer demo`)}`,
      "Interactive Learning",
      "English",
      "Find interactive demos and visual explanations.",
      true,
    ),

    make(
      "extra-practice",
      `${topic} — Coding Challenge Search`,
      "Codewars Search",
      `https://www.google.com/search?q=${encodeURIComponent(`site:codewars.com ${topic} coding challenges`)}`,
      "Practice & Challenges",
      "English",
      "Search for focused coding challenges.",
      true,
    ),

    make(
      "extra-github",
      `${topic} — GitHub Examples`,
      "GitHub",
      `https://github.com/search?q=${query}&type=repositories`,
      "GitHub Examples",
      "English",
      "Explore repositories and practical implementations.",
    ),

    make(
      "extra-books",
      `${topic} — Books & References`,
      "Google Books",
      `https://books.google.com/books?q=${query}`,
      "Books",
      "English",
      "Find books and reference material about this topic.",
    ),
  ];

  if (subjectId === "js") {
    resources.push(
      make(
        "extra-mdn",
        `${topic} — MDN JavaScript Reference`,
        "MDN",
        "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
        "Documentation",
        "English",
        "Browse the JavaScript reference and guides.",
      ),

      make(
        "extra-jstutor",
        "JavaScript Tutor — Execution Visualizer",
        "JavaScript Tutor",
        "https://pythontutor.com/javascript.html",
        "Interactive Learning",
        "English",
        "Step through JavaScript execution and inspect variables.",
      ),

      make(
        "extra-javascript-info",
        "The Modern JavaScript Tutorial",
        "JavaScript.info",
        "https://javascript.info/",
        "Documentation",
        "English",
        "A structured tutorial from fundamentals to advanced JavaScript.",
      ),
    );
  }

  if (subjectId === "ts") {
    resources.push(
      make(
        "extra-ts-docs",
        "TypeScript Handbook",
        "TypeScript Official",
        "https://www.typescriptlang.org/docs/handbook/intro.html",
        "Documentation",
        "English",
        "The official TypeScript Handbook.",
      ),

      make(
        "extra-ts-playground",
        "TypeScript Playground",
        "TypeScript Official",
        "https://www.typescriptlang.org/play/",
        "Interactive Learning",
        "English",
        "Write, compile and experiment with TypeScript.",
      ),
    );
  }

  if (subjectId === "ds" || subjectId === "alg") {
    resources.push(
      make(
        "extra-visualgo",
        "VisuAlgo",
        "VisuAlgo",
        "https://visualgo.net/en",
        "Interactive Learning",
        "English",
        "Explore interactive data structure and algorithm visualizations.",
      ),

      make(
        "extra-usfca",
        "Data Structure Visualizations",
        "USFCA",
        "https://www.cs.usfca.edu/~galles/visualization/Algorithms.html",
        "Interactive Learning",
        "English",
        "Watch animated demonstrations of common structures and algorithms.",
      ),

      make(
        "extra-cp",
        "CP-Algorithms",
        "CP-Algorithms",
        "https://cp-algorithms.com/",
        "Documentation",
        "English",
        "Read detailed algorithm and competitive-programming references.",
      ),
    );
  }

  if (subjectId === "ps") {
    resources.push(
      make(
        "extra-hackerrank",
        "HackerRank — Algorithms",
        "HackerRank",
        "https://www.hackerrank.com/domains/algorithms",
        "Practice & Challenges",
        "English",
        "Practice algorithmic thinking and coding problems.",
      ),

      make(
        "extra-leetcode",
        "LeetCode Problem Set",
        "LeetCode",
        "https://leetcode.com/problemset/",
        "Practice & Challenges",
        "English",
        "Practice coding problems by topic and difficulty.",
      ),

      make(
        "extra-neetcode",
        "NeetCode Roadmap",
        "NeetCode",
        "https://neetcode.io/roadmap",
        "Practice & Challenges",
        "English",
        "Follow a structured interview problem roadmap.",
      ),
    );
  }

  return resources;
}

// ============================================
// 5. PROGRESS HELPERS
// ============================================

function lessonIsComplete(id) {
  return Boolean(state.lessons[id]);
}

function countCompleted(list, predicate) {
  return list.filter(predicate).length;
}

function getSubjectProgress(subject) {
  const lessons = subject.levels.flatMap((level) => level.lessons);

  if (!lessons.length) return 0;

  return Math.round(
    (countCompleted(lessons, (item) => lessonIsComplete(item.id)) /
      lessons.length) *
      100,
  );
}

function getTotalLessons() {
  return allLessons().length;
}

function getCompletedLessons() {
  return countCompleted(allLessons(), (item) => lessonIsComplete(item.id));
}

function getCompletedResources() {
  return Object.values(state.resources).filter(Boolean).length;
}

function getCompletedExercises() {
  return Object.values(state.exercises).filter(Boolean).length;
}

// ============================================
// 6. SIDEBAR & DASHBOARD
// ============================================

const subjectNav = document.getElementById("subjectNav");
const dashboard = document.getElementById("dashboard");
const subjectPage = document.getElementById("subjectPage");

let currentSubject = null;

function init() {
  document.getElementById("todayLabel").textContent =
    new Date().toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  document.body.classList.toggle("dark", state.theme === "dark");

  renderNavigation();
  showDashboard();
  updateDashboard();
  updateMilestones();
}

function renderNavigation() {
  subjectNav.innerHTML = `
    <button class="nav-item active" data-dashboard>
      <span class="nav-icon">▦</span> Dashboard
    </button>

    ${subjects
      .map(
        (subject) => `
      <button class="nav-item" data-subject="${subject.id}">
        <span class="nav-icon">${subject.icon}</span>
        ${subject.name}
      </button>
    `,
      )
      .join("")}
  `;

  subjectNav
    .querySelector("[data-dashboard]")
    .addEventListener("click", showDashboard);

  subjectNav.querySelectorAll("[data-subject]").forEach((button) => {
    button.addEventListener("click", () => {
      showSubject(button.dataset.subject);
    });
  });
}

function setActiveNav(id) {
  subjectNav.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle(
      "active",
      id === "dashboard"
        ? button.hasAttribute("data-dashboard")
        : button.dataset.subject === id,
    );
  });
}

function showDashboard() {
  currentSubject = null;

  dashboard.classList.remove("hidden");
  subjectPage.classList.add("hidden");

  document.getElementById("pageTitle").textContent = "My Learning Dashboard";

  document.getElementById("pageSubtitle").textContent =
    "Learn consistently. Track every step.";

  setActiveNav("dashboard");
  updateDashboard();
  updateMilestones();
}

function updateDashboard() {
  const total = getTotalLessons();
  const done = getCompletedLessons();
  const progress = total ? Math.round((done / total) * 100) : 0;

  document.getElementById("overallProgress").textContent = progress + "%";

  document.getElementById("overallBar").style.width = progress + "%";

  document.getElementById("completedLessons").textContent = `${done}/${total}`;

  document.getElementById("completedResources").textContent =
    getCompletedResources();

  document.getElementById("completedExercises").textContent =
    getCompletedExercises();

  document.getElementById("pathCards").innerHTML = subjects
    .map((subject) => {
      const percent = getSubjectProgress(subject);

      const count = subject.levels.reduce(
        (sum, level) => sum + level.lessons.length,
        0,
      );

      return `
        <article class="path-card" data-open-subject="${subject.id}">
          <div class="path-card-top">
            <div class="path-icon">${subject.icon}</div>

            <div>
              <h3>${subject.name}</h3>
              <p>${count} lessons · ${subject.levels.length} levels</p>
            </div>
          </div>

          <div class="path-progress">
            <span>Progress</span>
            <strong>${percent}%</strong>
          </div>

          <div class="progress-track">
            <div
              class="progress-fill"
              style="width:${percent}%"
            ></div>
          </div>
        </article>
      `;
    })
    .join("");

  document.querySelectorAll("[data-open-subject]").forEach((card) => {
    card.addEventListener("click", () => {
      showSubject(card.dataset.openSubject);
    });
  });

  renderMilestones("dashboardMilestones");
}

function showSubject(subjectId) {
  const subject = subjects.find((item) => item.id === subjectId);

  if (!subject) return;

  currentSubject = subject;

  dashboard.classList.add("hidden");
  subjectPage.classList.remove("hidden");

  document.getElementById("pageTitle").textContent = subject.name;
  document.getElementById("pageSubtitle").textContent = subject.description;

  setActiveNav(subjectId);

  document.getElementById("searchInput").value = "";
  document.getElementById("statusFilter").value = "all";

  document.getElementById("levelFilter").innerHTML =
    `<option value="all">All levels</option>` +
    subject.levels
      .map(
        (level) => `
      <option value="${level.id}">${level.name}</option>
    `,
      )
      .join("");

  renderSubjectOverview(subject);
  renderMilestones("subjectMilestones", subjectId);
  renderLevels(subject);
}

function renderSubjectOverview(subject) {
  const percent = getSubjectProgress(subject);

  const total = subject.levels.reduce(
    (sum, level) => sum + level.lessons.length,
    0,
  );

  const done = subject.levels
    .flatMap((level) => level.lessons)
    .filter((item) => lessonIsComplete(item.id)).length;

  document.getElementById("subjectOverview").innerHTML = `
    <div class="subject-title-row">
      <div class="path-icon">${subject.icon}</div>

      <div>
        <h2>${subject.name}</h2>
        <p>${subject.description}</p>
      </div>
    </div>

    <div class="subject-progress-row">
      <span>${done} of ${total} lessons completed</span>
      <strong>${percent}%</strong>
    </div>

    <div class="progress-track">
      <div
        class="progress-fill"
        style="width:${percent}%"
      ></div>
    </div>
  `;
}

// ============================================
// 7. MILESTONES
// ============================================

function milestoneUnlocked(item) {
  return item.required.every((id) => lessonIsComplete(id));
}

function renderMilestones(containerId, subjectId = null) {
  const filtered = milestones.filter(
    (item) => !subjectId || item.target === subjectId,
  );

  const container = document.getElementById(containerId);

  if (!container) return;

  if (!filtered.length) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = `
    <div class="section-heading">
      <div>
        <p class="eyebrow">YOUR NEXT STEPS</p>
        <h2>Learning milestones</h2>
      </div>
    </div>

    ${filtered
      .map((item) => {
        const completed = item.required.filter(lessonIsComplete).length;
        const total = item.required.length;

        const progress = total ? Math.round((completed / total) * 100) : 0;

        const unlocked = progress === 100;

        const list = (items, className = "") => `
        <ul class="milestone-detail-list ${className}">
          ${items
            .map(
              (value) => `
            <li>${escapeHTML(value)}</li>
          `,
            )
            .join("")}
        </ul>
      `;

        return `
        <article class="milestone-card ${unlocked ? "unlocked" : ""}">

          <div class="milestone-card-top">
            <span class="milestone-status">
              ${unlocked ? "✓ READY TO START" : "IN PROGRESS"}
            </span>

            <span class="milestone-percent">
              ${progress}%
            </span>
          </div>

          <h3>${escapeHTML(item.title)}</h3>

          <p>${escapeHTML(item.description)}</p>

          <div class="milestone-progress-label">
            <span>${completed}/${total} prerequisites completed</span>
            <strong>${progress}%</strong>
          </div>

          <div class="progress-track">
            <div
              class="progress-fill"
              style="width:${progress}%"
            ></div>
          </div>

          <div class="milestone-details-grid">

            <div>
              <h4>Prerequisites</h4>
              ${list(item.prerequisites || [])}
            </div>

            <div>
              <h4>Readiness Check</h4>
              ${list(item.readiness || [])}
            </div>

            <div>
              <h4>Next Step</h4>
              <p>${escapeHTML(item.next)}</p>
            </div>

            <div>
              <h4>Study in Parallel</h4>
              ${list(item.parallel || [])}
            </div>

          </div>
        </article>
      `;
      })
      .join("")}
  `;
}

function updateMilestones() {
  renderMilestones("dashboardMilestones");

  if (currentSubject) {
    renderMilestones("subjectMilestones", currentSubject.id);
  }
}

// ============================================
// 8. LEVELS & LESSONS
// ============================================

function renderLevels(subject) {
  const query = document.getElementById("searchInput").value.toLowerCase();
  const levelFilter = document.getElementById("levelFilter").value;
  const statusFilter = document.getElementById("statusFilter").value;

  const filteredLevels = subject.levels.filter(
    (level) => levelFilter === "all" || level.id === levelFilter,
  );

  document.getElementById("levelsContainer").innerHTML =
    filteredLevels
      .map((level) => {
        const lessons = level.lessons.filter((item) => {
          const searchableText = [
            item.title,
            item.description,
            ...(item.learningOutcomes || []),
            ...(item.completionChecklist || []),
          ]
            .join(" ")
            .toLowerCase();

          const matchesSearch = searchableText.includes(query);
          const completed = lessonIsComplete(item.id);

          const matchesStatus =
            statusFilter === "all" ||
            (statusFilter === "completed" && completed) ||
            (statusFilter === "incomplete" && !completed);

          return matchesSearch && matchesStatus;
        });

        if (!lessons.length) return "";

        const done = lessons.filter((item) => lessonIsComplete(item.id)).length;

        return `
          <section class="level-card">

            <div class="level-header" data-toggle-level="${level.id}">
              <div>
                <h3>${level.name}</h3>
                <p>${level.description}</p>
              </div>

              <div>
                <strong>${done}/${lessons.length}</strong>　⌄
              </div>
            </div>

            <div class="level-body" id="body-${level.id}">
              ${lessons.map(renderLesson).join("")}
            </div>

          </section>
        `;
      })
      .join("") ||
    `<div class="empty-state">No lessons match your search.</div>`;

  document.querySelectorAll("[data-toggle-level]").forEach((header) => {
    header.addEventListener("click", () => {
      const body = document.getElementById(
        `body-${header.dataset.toggleLevel}`,
      );

      body.classList.toggle("hidden");
    });
  });

  attachLessonEvents();
}

function renderLesson(item) {
  const complete = lessonIsComplete(item.id);

  return `
    <article
      class="lesson-card ${complete ? "completed" : ""}"
      data-lesson-card="${escapeHTML(item.id)}"
    >

      <div class="lesson-heading">

        <input
          class="lesson-check"
          type="checkbox"
          data-lesson="${escapeHTML(item.id)}"
          ${complete ? "checked" : ""}
          aria-label="Mark ${escapeHTML(item.title)} completed"
        >

        <div class="lesson-main">
          <h4>${escapeHTML(item.title)}</h4>
          <p>${escapeHTML(item.description)}</p>

          <span class="lesson-complete" ${complete ? "" : "hidden"}>
            ✓ Lesson completed
          </span>
        </div>

      </div>

      <div class="lesson-details">

        <details class="learning-guide-details">
          <summary>Learning Outcomes & Practical Checklist</summary>
          ${renderLessonLearningGuide(item)}
        </details>

        <details class="lesson-resources-details">
          <summary>Explore recommended resources & practice</summary>

          ${renderMainRecommendedResources(item)}
          ${renderOtherResources(item)}
          ${renderCustomResources(item)}
          ${renderPractice(item)}

        </details>

      </div>

    </article>
  `;
}

function renderLessonLearningGuide(item) {
  const outcomes = item.learningOutcomes || [];
  const checklist = item.completionChecklist || [];

  return `
    <section class="lesson-learning-guide">

      <div class="learning-guide-column">
        <h5>What You Will Learn</h5>

        <ul>
          ${outcomes
            .map(
              (value) => `
            <li>${escapeHTML(value)}</li>
          `,
            )
            .join("")}
        </ul>
      </div>

      <div class="learning-guide-column readiness-column">
        <h5>By the End of This Lesson</h5>

        <p>Use this checklist to check your understanding:</p>

        <ul class="learning-checklist">
          ${checklist
            .map(
              (value, index) => `
            <li>
              <span class="checklist-number">${index + 1}</span>
              ${escapeHTML(value)}
            </li>
          `,
            )
            .join("")}
        </ul>
      </div>

    </section>
  `;
}

// ============================================
// RESOURCE SOURCE NAMES
// ============================================

function getResourceSourceName(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");

    const names = {
      "youtube.com": "YouTube",
      "youtu.be": "YouTube",
      "w3schools.com": "W3Schools",
      "javascript.info": "JavaScript.info",
      "developer.mozilla.org": "MDN",
      "typescriptlang.org": "TypeScript Official",
      "visualgo.net": "VisuAlgo",
      "geeksforgeeks.org": "GeeksforGeeks",
      "programiz.com": "Programiz",
      "leetcode.com": "LeetCode",
      "neetcode.io": "NeetCode",
      "codewars.com": "Codewars",
      "exercism.org": "Exercism",
      "freecodecamp.org": "freeCodeCamp",
      "bigocheatsheet.com": "Big-O Cheat Sheet",
      "hackerrank.com": "HackerRank",
      "cp-algorithms.com": "CP-Algorithms",
      "latentflip.com": "Loupe",
      "pythontutor.com": "Python Tutor",
    };

    return names[hostname] || hostname;
  } catch {
    return "External Resource";
  }
}

// ============================================
// MAIN RECOMMENDED RESOURCES
// ============================================

function renderMainRecommendedResources(item) {
  const data = item.resources || {};

  const candidates = [
    {
      group: "videos",
      lang: "ar",
      label: "Arabic video search",
      url: data.videos?.ar?.[0],
      note: "Search results — choose a focused explanation.",
    },
    {
      group: "articles",
      lang: "en",
      label: "Main written guide",
      url: data.articles?.en?.[0] || data.articles?.ar?.[0],
      note: "Reading resource selected for this topic.",
    },
    {
      group: "visual",
      lang: "en",
      label: "Visual / interactive resource",
      url: data.visual?.en?.[0] || data.visual?.ar?.[0],
      note: "Visual learning or documentation reference.",
    },
  ].filter((resource) => resource.url);

  return `
    <section class="main-recommended-section">

      <div class="resource-library-heading">
        <div>
          <h4>Main Recommended Resources</h4>
          <p>
            Start with these focused resources before exploring
            the full library.
          </p>
        </div>

        <span>${candidates.length} starting points</span>
      </div>

      <div class="main-recommended-grid">

        ${candidates
          .map((resource, index) => {
            const resourceIndex =
              data[resource.group]?.[resource.lang]?.indexOf(resource.url) ?? 0;

            const id = `${item.id}-${resource.group}-${resource.lang}-${resourceIndex}`;

            const checked = Boolean(state.resources[id]);
            const source = getResourceSourceName(resource.url);

            const isSearch =
              resource.group === "videos" ||
              /youtube\.com\/results|google\.com\/search/.test(resource.url);

            return `
            <article class="main-resource-card ${checked ? "completed" : ""}">

              <div class="main-resource-number">
                0${index + 1}
              </div>

              <div class="main-resource-body">

                <span class="main-resource-category">
                  ${escapeHTML(resource.label)}
                </span>

                <h5>${escapeHTML(source)}</h5>

                <p>${escapeHTML(resource.note)}</p>

                <div class="main-resource-actions">

                  <a
                    class="open-resource"
                    href="${escapeHTML(resource.url)}"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Resource ↗
                  </a>

                  <label class="resource-completion">
                    <input
                      type="checkbox"
                      data-resource="${escapeHTML(id)}"
                      ${checked ? "checked" : ""}
                    >
                    <span>
                      ${checked ? "Completed" : "Mark completed"}
                    </span>
                  </label>

                </div>

                ${
                  isSearch
                    ? `<small class="resource-disclosure">
                        Opens search results, not a single selected video.
                      </small>`
                    : ""
                }

              </div>
            </article>
          `;
          })
          .join("")}

      </div>
    </section>
  `;
}

// ============================================
// ADDITIONAL RESOURCES LIBRARY
// ============================================

function renderOtherResources(item) {
  const suggestions = getOtherResourceSuggestions(item);
  const custom = state.customResources[item.id] || [];

  const resources = [
    ...suggestions,

    ...custom.map((resource) => ({
      id: resource.id,
      title: resource.name,
      source: "My Added Resource",
      url: resource.url,
      type: "Other Resources",
      language: "Other",
      description: "A resource personally added by you.",
      isSearchResult: false,
    })),
  ];

  const completedCount = resources.filter((resource) =>
    Boolean(state.resources[`${item.id}-other-${resource.id}`]),
  ).length;

  const types = [
    "All",
    "Videos & Courses",
    "Articles & Tutorials",
    "Documentation",
    "Books",
    "Interactive Learning",
    "Practice & Challenges",
    "GitHub Examples",
    "Other Resources",
  ];

  const icons = {
    "Videos & Courses": "🎥",
    "Articles & Tutorials": "📚",
    Documentation: "📘",
    Books: "📖",
    "Interactive Learning": "🧩",
    "Practice & Challenges": "💻",
    "GitHub Examples": "📦",
    "Other Resources": "🔗",
  };

  return `
    <details class="extra-resources other-resources-section">

      <summary>
        Additional Resources Library (${resources.length})
      </summary>

      <div class="other-resources-content">

        <div class="other-resources-intro">
          <h4>Explore More Learning Resources</h4>

          <p>
            Browse videos, articles, official documentation, books,
            visual tools, coding challenges and GitHub examples.
          </p>
        </div>

        <div class="other-resources-progress">
          <span>
            Completed:
            <strong>${completedCount} / ${resources.length}</strong>
          </span>
        </div>

        <div class="other-resources-controls">

          <div class="other-resource-filters">
            ${types
              .map(
                (type) => `
              <button
                type="button"
                class="other-filter-btn ${type === "All" ? "active" : ""}"
                data-other-filter="${escapeHTML(type)}"
              >
                ${type === "All" ? "All Resources" : escapeHTML(type)}
              </button>
            `,
              )
              .join("")}
          </div>

          <div class="other-language-filter">
            <label for="other-language-${escapeHTML(item.id)}">
              Language
            </label>

            <select
              id="other-language-${escapeHTML(item.id)}"
              data-other-language="${escapeHTML(item.id)}"
            >
              <option value="All">All Languages</option>
              <option value="Arabic">Arabic</option>
              <option value="English">English</option>
              <option value="Other">My Resources</option>
            </select>
          </div>

        </div>

        <div class="other-resources-grid">

          ${resources
            .map((resource) => {
              const id = `${item.id}-other-${resource.id}`;
              const checked = Boolean(state.resources[id]);

              return `
              <article
                class="other-resource-card ${checked ? "completed" : ""}"
                data-resource-type="${escapeHTML(resource.type)}"
                data-resource-language="${escapeHTML(resource.language)}"
              >

                <div class="other-resource-top">
                  <span class="other-resource-icon">
                    ${icons[resource.type] || "🌐"}
                  </span>

                  <span class="other-resource-type">
                    ${escapeHTML(resource.type)}
                  </span>
                </div>

                <div class="other-resource-content">

                  <h5>${escapeHTML(resource.title)}</h5>

                  <p class="other-resource-description">
                    ${escapeHTML(resource.description || "")}
                  </p>

                  <div class="other-resource-meta">
                    <span>${escapeHTML(resource.source)}</span>
                    <span>${escapeHTML(resource.language)}</span>
                  </div>

                  <div class="other-resource-actions">

                    <a
                      class="open-resource"
                      href="${escapeHTML(resource.url)}"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Resource ↗
                    </a>

                    <label class="resource-completion">
                      <input
                        type="checkbox"
                        data-resource="${escapeHTML(id)}"
                        ${checked ? "checked" : ""}
                      >

                      <span>
                        ${checked ? "Completed" : "Mark completed"}
                      </span>
                    </label>

                  </div>

                  ${
                    resource.isSearchResult
                      ? `<small class="resource-disclosure">
                          Search results — review and choose a suitable result.
                        </small>`
                      : `<small class="resource-disclosure">
                          Direct resource
                        </small>`
                  }

                </div>
              </article>
            `;
            })
            .join("")}

        </div>

        <p class="other-resource-note">
          Search links open results on the selected platform; they are
          not claims that a specific video or article has been individually
          reviewed. Direct links open the named resource.
        </p>

      </div>
    </details>
  `;
}

// ============================================
// CUSTOM RESOURCES
// ============================================

function renderCustomResources(item) {
  return `
    <div class="custom-resource">

      <h5>✍️ My Own Resource</h5>

      <div class="form-row">
        <input
          type="text"
          id="custom-name-${item.id}"
          placeholder="Resource name"
        >

        <input
          type="url"
          id="custom-url-${item.id}"
          placeholder="https://example.com"
        >
      </div>

      <button
        class="small-btn"
        data-add-resource="${item.id}"
      >
        + Add my resource
      </button>

    </div>
  `;
}

// ============================================
// PRACTICE & EXERCISES
// ============================================

function renderPractice(item) {
  const exercises = item.exercises || practice();

  return `
    <div class="practice-section">

      <h5>💪 Practice & Exercises</h5>

      ${exercises
        .map((exercise, index) => {
          const id = `${item.id}-exercise-${index}`;

          return `
          <div class="practice-level ${state.exercises[id] ? "completed" : ""}">

            <strong>${escapeHTML(exercise.level)}</strong>

            <div class="resource-item">

              <input
                type="checkbox"
                data-exercise="${id}"
                ${state.exercises[id] ? "checked" : ""}
              >

              <a
                href="${escapeHTML(exercise.url)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                Practice exercises ↗
              </a>

            </div>
          </div>
        `;
        })
        .join("")}

    </div>
  `;
}

// ============================================
// 9. INTERACTION EVENTS
// ============================================

function attachLessonEvents() {
  // Lesson completion
  document.querySelectorAll("[data-lesson]").forEach((input) => {
    input.addEventListener("change", () => {
      const lessonId = input.dataset.lesson;

      state.lessons[lessonId] = input.checked;

      const card = input.closest(".lesson-card");

      if (card) {
        card.classList.toggle("completed", input.checked);

        const label = card.querySelector(".lesson-complete");

        if (label) {
          label.hidden = !input.checked;
        }
      }

      const levelCard = input.closest(".level-card");

      if (levelCard) {
        const levelChecks = [...levelCard.querySelectorAll("[data-lesson]")];

        const completed = levelChecks.filter(
          (checkbox) => checkbox.checked,
        ).length;

        const counter = levelCard.querySelector(".level-header strong");

        if (counter) {
          counter.textContent = `${completed}/${levelChecks.length}`;
        }
      }

      saveState();

      if (currentSubject) {
        renderSubjectOverview(currentSubject);
      }
    });
  });

  // Resource completion
  document.querySelectorAll("[data-resource]").forEach((input) => {
    input.addEventListener("change", () => {
      const resourceId = input.dataset.resource;

      state.resources[resourceId] = input.checked;

      const item = input.closest(
        ".resource-item, .main-resource-card, .other-resource-card",
      );

      if (item) {
        item.classList.toggle("completed", input.checked);

        const status = item.querySelector(
          ".resource-status, .other-resource-status, .resource-completion span",
        );

        if (status) {
          status.textContent = input.checked ? "Completed" : "Mark completed";
        }
      }

      const library = input.closest(".other-resources-section");

      if (library) {
        const total = library.querySelectorAll(".other-resource-card").length;

        const completed = library.querySelectorAll(
          ".other-resource-card [data-resource]:checked",
        ).length;

        const counter = library.querySelector(
          ".other-resources-progress strong",
        );

        if (counter) {
          counter.textContent = `${completed} / ${total}`;
        }
      }

      saveState();
    });
  });

  // Exercise completion
  document.querySelectorAll("[data-exercise]").forEach((input) => {
    input.addEventListener("change", () => {
      state.exercises[input.dataset.exercise] = input.checked;

      const label = input.closest(".practice-level");

      if (label) {
        label.classList.toggle("completed", input.checked);
      }

      saveState();
    });
  });

  // Add custom resource
  document.querySelectorAll("[data-add-resource]").forEach((button) => {
    button.addEventListener("click", () => {
      const lessonId = button.dataset.addResource;

      const nameInput = document.getElementById(`custom-name-${lessonId}`);

      const urlInput = document.getElementById(`custom-url-${lessonId}`);

      const name = nameInput?.value.trim() || "";
      const url = urlInput?.value.trim() || "";

      if (!name) {
        return alert("Please enter the resource name.");
      }

      if (!url || !isValidUrl(url)) {
        return alert(
          "Please enter a valid URL starting with http:// or https://",
        );
      }

      const resource = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        url,
      };

      state.customResources[lessonId] ||= [];
      state.customResources[lessonId].push(resource);

      saveState();

      if (currentSubject) {
        renderLevels(currentSubject);
      }
    });
  });
}

// ============================================
// 10. OTHER RESOURCES FILTERS
// ============================================

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-other-filter]");

  if (!button) return;

  const section = button.closest(".other-resources-section");

  if (!section) return;

  section.querySelectorAll(".other-filter-btn").forEach((btn) => {
    btn.classList.remove("active");
  });

  button.classList.add("active");

  const selectedType = button.dataset.otherFilter;

  const languageSelect = section.querySelector("[data-other-language]");

  const selectedLanguage = languageSelect?.value || "All";

  filterOtherResources(section, selectedType, selectedLanguage);
});

document.addEventListener("change", (event) => {
  if (!event.target.matches("[data-other-language]")) return;

  const section = event.target.closest(".other-resources-section");

  if (!section) return;

  const activeButton = section.querySelector(".other-filter-btn.active");

  const selectedType = activeButton?.dataset.otherFilter || "All";

  filterOtherResources(section, selectedType, event.target.value);
});

function filterOtherResources(section, selectedType, selectedLanguage) {
  section.querySelectorAll(".other-resource-card").forEach((card) => {
    const matchesType =
      selectedType === "All" || card.dataset.resourceType === selectedType;

    const matchesLanguage =
      selectedLanguage === "All" ||
      card.dataset.resourceLanguage === selectedLanguage;

    card.style.display = matchesType && matchesLanguage ? "" : "none";
  });
}

// ============================================
// 11. GENERAL HELPERS
// ============================================

function isValidUrl(value) {
  try {
    const url = new URL(value);

    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

// ============================================
// 12. SEARCH & FILTERS
// ============================================

document.getElementById("searchInput").addEventListener("input", () => {
  if (currentSubject) {
    renderLevels(currentSubject);
  }
});

document.getElementById("levelFilter").addEventListener("change", () => {
  if (currentSubject) {
    renderLevels(currentSubject);
  }
});

document.getElementById("statusFilter").addEventListener("change", () => {
  if (currentSubject) {
    renderLevels(currentSubject);
  }
});

// ============================================
// 13. THEME
// ============================================

document.getElementById("themeBtn").addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";

  document.body.classList.toggle("dark", state.theme === "dark");

  saveState();
});

// ============================================
// 14. EXPORT PROGRESS
// ============================================

document.getElementById("exportBtn").addEventListener("click", () => {
  const file = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });

  const link = document.createElement("a");

  link.href = URL.createObjectURL(file);
  link.download = "my-learning-progress.json";

  link.click();

  URL.revokeObjectURL(link.href);
});

// ============================================
// 15. IMPORT PROGRESS
// ============================================

document.getElementById("importInput").addEventListener("change", (event) => {
  const file = event.target.files[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);

      if (
        !imported ||
        typeof imported !== "object" ||
        Array.isArray(imported)
      ) {
        throw new Error("Invalid progress file");
      }

      for (const key of [
        "lessons",
        "resources",
        "exercises",
        "customResources",
      ]) {
        if (
          imported[key] !== undefined &&
          (!imported[key] ||
            typeof imported[key] !== "object" ||
            Array.isArray(imported[key]))
        ) {
          throw new Error(`Invalid ${key} data`);
        }
      }

      if (
        !confirm(
          "Importing will replace your current saved progress. Continue?",
        )
      ) {
        event.target.value = "";
        return;
      }

      state = {
        ...state,
        ...imported,

        lessons: imported.lessons || {},
        resources: imported.resources || {},
        exercises: imported.exercises || {},
        customResources: imported.customResources || {},

        theme: imported.theme === "dark" ? "dark" : "light",
      };

      normalizeState();

      saveState();

      location.reload();
    } catch (error) {
      console.error("Import error:", error);

      alert(
        "Could not import this file. Please select a valid Learning Tracker backup.",
      );
    }
  };

  reader.readAsText(file);
});

// ============================================
// 16. START APPLICATION
// ============================================

init();
