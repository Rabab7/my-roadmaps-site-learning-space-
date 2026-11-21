import type {
  ExerciseItem,
  LessonDifficulty,
  LessonItem,
  MilestoneItem,
  ResourceCategory,
  ResourceItem,
  SubjectItem,
} from "../models/curriculum.models";

export const DIRECT_RESOURCES: Record<string, ResourceItem> = {
  // Arabic Video Playlists & Videos
  elzeroJsPlaylist: {
    id: "ar-elzero-js-playlist",
    title: "Elzero Web School — Learn JavaScript in Arabic (Full Bootcamp)",
    author: "أسامة الزيرو · Elzero Web School",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    duration: "188 lessons",
    url: "https://www.youtube.com/playlist?list=PLDoPjvoNmBAx3kiplQR_oeDqLDBUDYwVv",
    why: "أشمل كورس جافاسكريبت عربي من الأساسيات لحد الـ OOP والـ Async مع تطبيقات وتحديات.",
    cta: "Open Playlist",
  },
  elzeroJsVarVideo: {
    id: "ar-elzero-js-var",
    title: "Elzero — #011 Variables Introduction (شرح المتغيرات)",
    author: "أسامة الزيرو · Elzero Web School",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=NgLgguhL2to",
    why: "شرح مباشر لمفهوم المتغيرات في JavaScript وازاي الكود بيتعامل مع الذاكرة.",
    cta: "Watch Video",
  },
  elzeroJsPromiseVideo: {
    id: "ar-elzero-js-promise",
    title: "Elzero — #180 Promise Intro & Asynchronous JS",
    author: "أسامة الزيرو · Elzero Web School",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=PI2zuNkELTs",
    why: "شرح عملي واضح لبنية الـ Promises وكيفية التعامل مع العمليات غير المتزامنة.",
    cta: "Watch Video",
  },
  elzeroJsPlan: {
    id: "ar-elzero-js-plan",
    title: "خطة دراسة كورس JavaScript Bootcamp + التكليفات",
    author: "Elzero Academy",
    language: "Arabic",
    type: "Articles & Tutorials",
    format: "Study Plan",
    url: "https://elzero.org/study/javascript-bootcamp-2021-study-plan/",
    why: "خطة أسبوعية منظمة بالدروس والتكليفات العملية لكل جزء في الجافاسكريبت.",
    cta: "Open Guide",
  },
  abdelrahmanJsPlaylist: {
    id: "ar-abdelrahman-js",
    title: "كورس جافا سكريبت كامل | JavaScript Tutorial",
    author: "عبد الرحمن جمال · Abdelrahman Gamal",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLknwEmKsW8OuTqUDaFRBiAViDZ5uI3VcE",
    why: "شرح سلس ومباشر بأمثلة عملية سريعة ومشاريع تطبيقية مثل CRUDS.",
    cta: "Open Playlist",
  },
  elzeroTsPlaylist: {
    id: "ar-elzero-ts",
    title: "Elzero Web School — Learn TypeScript 2022 (كورس تايب سكريبت)",
    author: "أسامة الزيرو · Elzero Web School",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    duration: "38 lessons",
    url: "https://www.youtube.com/playlist?list=PLDoPjvoNmBAy532K9M_fjiAmrJ0gkCyLJ",
    why: "أفضل شرح عربي منظم للـ TypeScript من أول tsconfig لحد Generics والـ OOP.",
    cta: "Open Playlist",
  },
  elzeroTsPlan: {
    id: "ar-elzero-ts-plan",
    title: "خطة دراسة TypeScript 2022 + التكليفات",
    author: "Elzero Academy",
    language: "Arabic",
    type: "Articles & Tutorials",
    format: "Study Plan",
    url: "https://elzero.org/study/typescript-2022-study-plan/",
    why: "ملخص أسبوعي مرتب لدروس التايب سكريبت مع تمارين على كل مستوى.",
    cta: "Open Guide",
  },
  adelNasimDsPlaylist: {
    id: "ar-adel-ds",
    title: "Data Structures Full Course In Arabic (كورس تراكيب البيانات)",
    author: "عادل نسيم · Adel Nasim",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    duration: "37 lessons",
    url: "https://www.youtube.com/playlist?list=PLDoPjvoNmBAw_t_XWUFbBX5c9MaiUDHVv",
    why: "شرح أكاديمي وعملي ممتاز لهياكل البيانات (Linked List, Stack, Queue, Tree, Sort).",
    cta: "Open Playlist",
  },
  programmingAdvicesAlg1: {
    id: "ar-abuhadhoud-alg1",
    title: "Algorithms & Problem Solving — Level 1",
    author: "محمد أبو هدهود · Programming Advices",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://youtube.com/playlist?list=PL3X--QIIK-OHgMV2yBz3GLfM5d_5BxOSj",
    why: "يبني طريقة التفكير المنطقي وتحليل المشكلة قبل كتابة الكود خطوة بخطوة.",
    cta: "Open Playlist",
  },
  programmingAdvicesAlg2: {
    id: "ar-abuhadhoud-alg2",
    title: "Algorithms & Problem Solving — Advanced Track",
    author: "محمد أبو هدهود · Programming Advices",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://youtube.com/playlist?list=PL3X--QIIK-OEwPmZVfltqCYy6_RuwXr4A",
    why: "تطبيقات متدرجة في الخوارزميات وبناء الحلول النظيفة.",
    cta: "Open Playlist",
  },
  elzeroPsPlaylist: {
    id: "ar-elzero-ps",
    title: "Elzero — Problem Solving Practice Playlist",
    author: "أسامة الزيرو · Elzero Web School",
    language: "Arabic",
    type: "Practice & Coding Challenges",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLDoPjvoNmBAwgefuRqj8OB5ioMT1eC_EZ",
    why: "تحديات وحلول عملية تساعدك على التفكير المنهجي في المسائل البرمجية.",
    cta: "Open Playlist",
  },
  mostafaSaadChannel: {
    id: "ar-mostafa-saad-yt",
    title: "Arabic Competitive Programming — Algorithms & Sheets",
    author: "د. مصطفى سعد إبراهيم",
    language: "Arabic",
    type: "Videos & Courses",
    format: "Channel Playlists",
    url: "https://www.youtube.com/@ArabicCompetitiveProgramming/playlists",
    why: "مرجع عربي أساسي في الـ Problem Solving والخوارزميات والـ DP والـ Graphs.",
    cta: "Open Playlists",
  },
  mostafaSaadGithub: {
    id: "ar-mostafa-saad-gh",
    title: "ArabicCompetitiveProgramming — Roadmap & Practice Sheets",
    author: "د. مصطفى سعد · GitHub",
    language: "Arabic",
    type: "GitHub Repositories & Examples",
    format: "Repository",
    url: "https://github.com/mostafa-saad/ArabicCompetitiveProgramming",
    why: "ملفات الشيتات وخرائط المذاكرة الرسمية لمستويات الـ Junior والـ Algorithms.",
    cta: "Open Repository",
  },

  // Arabic Docs & Articles
  hsoubJsWiki: {
    id: "ar-hsoub-wiki-js",
    title: "موسوعة حسوب — توثيق JavaScript العربي",
    author: "موسوعة حسوب · Hsoub Wiki",
    language: "Arabic",
    type: "Official Documentation",
    format: "Documentation",
    url: "https://wiki.hsoub.com/JavaScript",
    why: "أقوى مرجع عربي موثق لدوال وكائنات JavaScript مشابه لـ MDN بالأمثلة.",
    cta: "Read Docs",
  },
  hsoubJsArticles: {
    id: "ar-hsoub-academy-js",
    title: "أكاديمية حسوب — مقالات ودروس JavaScript",
    author: "أكاديمية حسوب · Hsoub Academy",
    language: "Arabic",
    type: "Articles & Tutorials",
    format: "Articles",
    url: "https://academy.hsoub.com/programming/javascript/",
    why: "مقالات عربية عميقة تغطي المفاهيم الأساسية والمتقدمة والـ Async والـ OOP.",
    cta: "Read Articles",
  },
  elzeroJsTutorials: {
    id: "ar-elzero-tutorials",
    title: "دروس ومقالات JavaScript العملية — أكاديمية الزيرو",
    author: "Elzero Academy",
    language: "Arabic",
    type: "Articles & Tutorials",
    format: "Tutorials",
    url: "https://elzero.org/category/tutorials/javascript-tutorials/",
    why: "مقالات قصيرة مركزة على حالات عملية وأفكار متكررة في المشاريع.",
    cta: "Read Tutorials",
  },

  // English Videos & Playlists
  fccJsCourse: {
    id: "en-fcc-js",
    title: "freeCodeCamp — JavaScript Programming Full Course",
    author: "freeCodeCamp.org",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=PkZVyWLZIvc",
    why: "Clear, beginner-friendly walkthrough of core JavaScript syntax with hands-on mini-apps.",
    cta: "Watch Video",
  },
  netNinjaJsPlaylist: {
    id: "en-netninja-js",
    title: "Net Ninja — Modern JavaScript Tutorial (Playlist)",
    author: "Net Ninja",
    language: "English",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PL4cUxeGkcC9haFPT7J25Q9GRB_ZkFrQAc",
    why: "Well-paced modern ES6+ series covering functions, objects, DOM, and async JS.",
    cta: "Open Playlist",
  },
  wdsClosures: {
    id: "en-wds-closures",
    title: "Web Dev Simplified — JavaScript Closures Explained",
    author: "Web Dev Simplified",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    duration: "~13 min",
    url: "https://www.youtube.com/watch?v=47SPG8TvUXA",
    why: "Breaks down lexical scope and closures visually with clean real-world examples.",
    cta: "Watch Video",
  },
  wdsDestructuring: {
    id: "en-wds-destructuring",
    title: "Web Dev Simplified — Array & Object Destructuring",
    author: "Web Dev Simplified",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=NIq3qLaHCIs",
    why: "Practical comparison showing how destructuring and spread simplify everyday code.",
    cta: "Watch Video",
  },
  wdsPromises: {
    id: "en-wds-promises",
    title: "Web Dev Simplified — JavaScript Promises in 10 Minutes",
    author: "Web Dev Simplified",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    duration: "~10 min",
    url: "https://www.youtube.com/watch?v=DHvZLI7Db8E",
    why: "Concise side-by-side comparison converting callback hell into clean Promises.",
    cta: "Watch Video",
  },
  wdsAsyncAwait: {
    id: "en-wds-async",
    title: "Web Dev Simplified — JavaScript Async / Await",
    author: "Web Dev Simplified",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=V_Kr9OSfDeU",
    why: "Shows how async/await builds on Promises and how to handle errors with try/catch.",
    cta: "Watch Video",
  },
  philipEventLoop: {
    id: "en-philip-eventloop",
    title: "What the heck is the event loop anyway? (JSConf EU)",
    author: "Philip Roberts",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Video + Visual Demo",
    url: "https://www.youtube.com/watch?v=8aGhZQkoFbQ",
    why: "The iconic visual talk explaining Call Stack, Web APIs, and the Callback Queue.",
    cta: "Watch Video",
  },
  moshTsVideo: {
    id: "en-mosh-ts",
    title: "Programming with Mosh — TypeScript Tutorial for Beginners",
    author: "Programming with Mosh",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    duration: "~1 hr",
    url: "https://www.youtube.com/watch?v=UJjMp7kglBE",
    why: "Crisp, structured 1-hour walkthrough of TypeScript setup, types, functions, and unions.",
    cta: "Watch Video",
  },
  fccTsCourse: {
    id: "en-fcc-ts",
    title: "freeCodeCamp — Learn TypeScript Full Course",
    author: "freeCodeCamp.org",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=BCg4U1FzODs",
    why: "Deep-dive TypeScript course from basic annotations to interfaces, classes, and generics.",
    cta: "Watch Video",
  },
  traversyTsCourse: {
    id: "en-traversy-ts",
    title: "Traversy Media — TypeScript Crash Course",
    author: "Traversy Media",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=GlKmqgaosUQ",
    why: "Practical crash course focused on compiler configuration, interfaces, and classes.",
    cta: "Watch Video",
  },
  fccDsaJs: {
    id: "en-fcc-dsa-js",
    title: "freeCodeCamp — Data Structures & Algorithms in JavaScript",
    author: "freeCodeCamp.org",
    language: "English",
    type: "Videos & Courses",
    format: "Video",
    url: "https://www.youtube.com/watch?v=t2CEgPswS3U",
    why: "Implements Stacks, Queues, Linked Lists, BSTs, Hash Tables, and Graphs directly in JS.",
    cta: "Watch Video",
  },
  abdulBariAlgPlaylist: {
    id: "en-abdul-bari-alg",
    title: "Abdul Bari — Algorithms Full Course Playlist",
    author: "Abdul Bari",
    language: "English",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLDN4rrl48XKpZkf03iYFl-O29szjTrs_O",
    why: "Gold-standard visual & mathematical explanation of Big O, sorting, greedy, and DP.",
    cta: "Open Playlist",
  },
  neetcodeBlind75: {
    id: "en-neetcode-blind75",
    title: "NeetCode — Blind 75 Problem Solving Playlist",
    author: "NeetCode",
    language: "English",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLot-Xpze53ldVwtstag2TL4HQhAnC8ATf",
    why: "Step-by-step pattern walkthroughs using drawings before coding.",
    cta: "Open Playlist",
  },
  neetcodeTrees: {
    id: "en-neetcode-trees",
    title: "NeetCode — Trees & Binary Tree Patterns",
    author: "NeetCode",
    language: "English",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLot-Xpze53ldg4pN6PfzoJY7KsKcxF1jg",
    why: "Focused visual solutions for DFS, BFS, recursion, and BST interview problems.",
    cta: "Open Playlist",
  },
  neetcodeGraphs: {
    id: "en-neetcode-graphs",
    title: "NeetCode — Graph Algorithms & Traversal Playlist",
    author: "NeetCode",
    language: "English",
    type: "Videos & Courses",
    format: "Playlist",
    url: "https://www.youtube.com/playlist?list=PLot-Xpze53ldBT_7QA8NVot219jFNr_GI",
    why: "Covers BFS, DFS, Topological Sort, and Union-Find with clear visual diagrams.",
    cta: "Open Playlist",
  },

  // Interactive Visualizers & Playgrounds
  jsTutor: {
    id: "en-jstutor",
    title: "JavaScript Tutor — Step-by-Step Execution Visualizer",
    author: "Python Tutor",
    language: "English",
    type: "Interactive Learning",
    format: "Interactive Tool",
    url: "https://pythontutor.com/javascript.html",
    why: "Watch variables, memory references, closures, and the call stack update line by line.",
    cta: "Open Interactive Demo",
  },
  jsv9000: {
    id: "en-jsv9000",
    title: "JS Visualizer 9000 — Event Loop, Microtasks & Call Stack",
    author: "JSV9000",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://www.jsv9000.app",
    why: "Simulate Promises, setTimeout, Call Stack, Microtask Queue, and Task Queue visually.",
    cta: "Open Interactive Demo",
  },
  loupe: {
    id: "en-loupe",
    title: "Loupe — Call Stack & Event Loop Visualizer",
    author: "Philip Roberts",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://latentflip.com/loupe/",
    why: "Interactive sandbox to trace how asynchronous callbacks move through Web APIs and the queue.",
    cta: "Open Interactive Demo",
  },
  tsPlayground: {
    id: "en-ts-playground",
    title: "TypeScript Official Playground",
    author: "TypeScript Team",
    language: "English",
    type: "Interactive Learning",
    format: "Interactive Sandbox",
    url: "https://www.typescriptlang.org/play",
    why: "Test type inference, compiler errors, and inspect compiled JS side by side.",
    cta: "Open Interactive Demo",
  },
  recursionViz: {
    id: "en-recursion-viz",
    title: "Recursion Tree Visualizer",
    author: "Recursion Visualizer",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://recursion.vercel.app/",
    why: "Draws the exact recursive call tree so you can see overlapping subproblems and base cases.",
    cta: "Open Interactive Demo",
  },
  visualgoHome: {
    id: "en-visualgo-home",
    title: "VisuAlgo — Algorithm & Data Structure Animations",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en",
    why: "Interactive animations with pseudocode highlighting for core CS structures.",
    cta: "Open Interactive Demo",
  },
  visualgoArray: {
    id: "en-visualgo-array",
    title: "VisuAlgo — Array & Sorting Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/array",
    why: "See array indexing, memory layout, and array operations animated step by step.",
    cta: "Open Interactive Demo",
  },
  visualgoList: {
    id: "en-visualgo-list",
    title: "VisuAlgo — Linked List, Stack & Queue Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/list",
    why: "Animate pointer updates for insert, delete, push, pop, enqueue, and dequeue.",
    cta: "Open Interactive Demo",
  },
  visualgoHash: {
    id: "en-visualgo-hash",
    title: "VisuAlgo — Hash Table & Collision Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/hashtable",
    why: "Explore hash functions, chaining, and open addressing visually.",
    cta: "Open Interactive Demo",
  },
  visualgoBst: {
    id: "en-visualgo-bst",
    title: "VisuAlgo — Binary Trees & BST Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/bst",
    why: "Trace tree insertions, deletions, and Inorder/Preorder/Postorder traversals.",
    cta: "Open Interactive Demo",
  },
  visualgoHeap: {
    id: "en-visualgo-heap",
    title: "VisuAlgo — Binary Heap & Priority Queue Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/heap",
    why: "Watch heapify up/down operations maintain the min/max heap property.",
    cta: "Open Interactive Demo",
  },
  visualgoGraph: {
    id: "en-visualgo-graph",
    title: "VisuAlgo — Graph Data Structures Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/graphds",
    why: "Compare Adjacency Matrix vs Adjacency List representations interactively.",
    cta: "Open Interactive Demo",
  },
  visualgoSorting: {
    id: "en-visualgo-sorting",
    title: "VisuAlgo — Sorting & Binary Search Animations",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/sorting",
    why: "Compare Bubble, Selection, Insertion, Merge, and Quick Sort side by side.",
    cta: "Open Interactive Demo",
  },
  visualgoBfsDfs: {
    id: "en-visualgo-bfsdfs",
    title: "VisuAlgo — BFS & DFS Graph Traversal Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/dfsbfs",
    why: "Watch how BFS uses a Queue while DFS explores depth-first with a Stack/Recursion.",
    cta: "Open Interactive Demo",
  },
  visualgoSssp: {
    id: "en-visualgo-sssp",
    title: "VisuAlgo — Shortest Paths (Dijkstra) Visualizer",
    author: "VisuAlgo",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Visualizer",
    url: "https://visualgo.net/en/sssp",
    why: "Step through edge relaxation and distance table updates in Dijkstra's algorithm.",
    cta: "Open Interactive Demo",
  },
  algorithmVisualizer: {
    id: "en-alg-visualizer",
    title: "Algorithm Visualizer — Interactive Code & Animation",
    author: "Algorithm Visualizer",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Tool",
    url: "https://algorithm-visualizer.org/",
    why: "Run real JS/C++ algorithm implementations alongside synchronized visual animations.",
    cta: "Open Interactive Demo",
  },
  usfcaVisualizations: {
    id: "en-usfca-viz",
    title: "USFCA — Data Structure & Algorithm Visualizations",
    author: "University of San Francisco",
    language: "English",
    type: "Visual Explanations & Simulations",
    format: "Interactive Tool",
    url: "https://www.cs.usfca.edu/~galles/visualization/Algorithms.html",
    why: "Classic university visualizers for Tries, Disjoint Sets, Heaps, Trees, and Graphs.",
    cta: "Open Interactive Demo",
  },
  diagramsNet: {
    id: "en-diagrams-net",
    title: "diagrams.net (draw.io) — Flowchart Builder",
    author: "diagrams.net",
    language: "English",
    type: "Interactive Learning",
    format: "Interactive Tool",
    url: "https://app.diagrams.net/",
    why: "Sketch flowcharts and trace decision trees before writing a single line of code.",
    cta: "Open Interactive Demo",
  },

  // Books & GitHub Repositories
  eloquentJsBook: {
    id: "en-book-eloquent-js",
    title: "Eloquent JavaScript (Interactive Online Book)",
    author: "Marijn Haverbeke",
    language: "English",
    type: "Books & Learning Guides",
    format: "Interactive Book",
    url: "https://eloquentjavascript.net/",
    why: "Deep, free programming book with runnable in-browser code sandboxes and chapter exercises.",
    cta: "Read Book",
  },
  jsInfoHome: {
    id: "en-book-jsinfo",
    title: "The Modern JavaScript Tutorial (Complete Guide)",
    author: "Ilya Kantor · javascript.info",
    language: "English",
    type: "Books & Learning Guides",
    format: "Online Book",
    url: "https://javascript.info/",
    why: "Comprehensive, cleanly structured JavaScript textbook from basics to internals.",
    cta: "Read Guide",
  },
  ghJsAlgorithms: {
    id: "en-gh-trekhleb",
    title: "trekhleb/javascript-algorithms",
    author: "GitHub · Oleksii Trekhleb",
    language: "English",
    type: "GitHub Repositories & Examples",
    format: "GitHub Repo",
    url: "https://github.com/trekhleb/javascript-algorithms",
    why: "Full JavaScript implementations of data structures and algorithms with complexity notes.",
    cta: "Open Repo",
  },
  ghCleanCodeJs: {
    id: "en-gh-cleancode",
    title: "ryanmcdermott/clean-code-javascript",
    author: "GitHub · Ryan McDermott",
    language: "English",
    type: "GitHub Repositories & Examples",
    format: "GitHub Repo",
    url: "https://github.com/ryanmcdermott/clean-code-javascript",
    why: "Practical JavaScript principles for writing readable functions, objects, and error handling.",
    cta: "Open Repo",
  },
  ghJsQuestions: {
    id: "en-gh-jsquestions",
    title: "lydiahallie/javascript-questions",
    author: "GitHub · Lydia Hallie",
    language: "English",
    type: "Practice & Coding Challenges",
    format: "GitHub Quiz",
    url: "https://github.com/lydiahallie/javascript-questions",
    why: "Interactive output-prediction questions testing scope, closures, hoisting, and the event loop.",
    cta: "Open Quiz",
  },
  neetcodeRoadmap: {
    id: "en-neetcode-roadmap",
    title: "NeetCode Practice Roadmap",
    author: "NeetCode",
    language: "English",
    type: "Practice & Coding Challenges",
    format: "Practice Roadmap",
    url: "https://neetcode.io/roadmap",
    why: "Structured dependency graph of coding problems from Arrays to DP and Graphs.",
    cta: "Open Roadmap",
  },
  exercismJs: {
    id: "en-exercism-js",
    title: "Exercism — JavaScript Practice Track",
    author: "Exercism",
    language: "English",
    type: "Practice & Coding Challenges",
    format: "Practice Track",
    url: "https://exercism.org/tracks/javascript",
    why: "Guided coding exercises with automated tests and optional community mentoring.",
    cta: "Open Track",
  },
  exercismTs: {
    id: "en-exercism-ts",
    title: "Exercism — TypeScript Practice Track",
    author: "Exercism",
    language: "English",
    type: "Practice & Coding Challenges",
    format: "Practice Track",
    url: "https://exercism.org/tracks/typescript",
    why: "Hands-on TypeScript exercises covering type safety, classes, and generics.",
    cta: "Open Track",
  },
};

function makeDoc(id: string, title: string, author: string, url: string, why: string, type: ResourceCategory = 'Official Documentation'): ResourceItem {
  return {
    id,
    title,
    author,
    language: "English",
    type,
    format: type === "Official Documentation" ? "Official Docs" : "Article",
    url,
    why,
    cta: type === "Official Documentation" ? "Read Docs" : "Read Article",
  };
}

// ============================================
// 2. SPECIFIC LESSON OUTCOMES, CHECKLISTS & RESOURCES
// ============================================

interface LessonSpec { difficulty: LessonDifficulty; studyTime: string; keywords: string[]; outcomes: string[]; checklist: string[]; mainAr: ResourceItem[]; mainEn: ResourceItem[]; exercises: ExerciseItem[]; }

const LESSON_SPECS: Record<string, LessonSpec> = {
  // --- JavaScript Level 1 ---
  "js1-1": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["let", "const", "var", "hoisting", "tdz", "declaration"],
    outcomes: [
      "Differentiate between let, const, and var in reassignment and block vs function scope.",
      "Explain why accessing let or const before declaration throws a Temporal Dead Zone error.",
      "Predict when const allows mutating properties inside an object or array.",
      "Follow clean naming rules and prefer const by default in modern JavaScript.",
    ],
    checklist: [
      "I can explain the difference between let, const, and var without notes.",
      "I know why var leaks out of if/for blocks while let and const stay block-scoped.",
      "I can explain what happens when you mutate a const array vs reassign it.",
      "I can refactor legacy var code into safe const/let declarations.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsVarVideo, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js1-1-jsinfo", "JavaScript.info — Variables", "JavaScript.info", "https://javascript.info/variables", "Clear, beginner-friendly guide covering variable naming, let, and const."),
      makeDoc("js1-1-fcc", "JavaScript Variables Beginner's Guide", "freeCodeCamp", "https://www.freecodecamp.org/news/javascript-variables-beginners-guide/", "Practical examples comparing var, let, and const in real code.", "Articles & Tutorials"),
      DIRECT_RESOURCES.jsTutor,
    ],
    exercises: [
      { title: "Scope & Reassignment Drill", description: "Predict and verify output for let, const, and var inside nested blocks.", level: "Easy", topic: "Variables", url: "https://www.w3schools.com/js/exercise_js.asp" },
      { title: "Exercism JS Basics", description: "Practice variable declarations and constants in guided JS exercises.", level: "Easy", topic: "Variables", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js1-2": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["primitive", "typeof", "coercion", "truthy", "falsy", "nan", "null", "undefined"],
    outcomes: [
      "Identify all 7 JavaScript primitive types and distinguish them from reference objects.",
      "Explain the difference between null, undefined, and NaN (including typeof null quirk).",
      "Convert explicitly between String, Number, and Boolean without accidental coercion bugs.",
      "List the 6 falsy values in JavaScript and predict truthy/falsy evaluations.",
    ],
    checklist: [
      "I can name every primitive data type and check it safely with typeof / Number.isNaN.",
      "I understand implicit vs explicit type conversion (+ vs Number()).",
      "I remember all falsy values: false, 0, '', null, undefined, NaN.",
      "I can trace expressions like '5' + 2 vs '5' - 2 accurately.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.abdelrahmanJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js1-2-jsinfo", "JavaScript.info — Data Types", "JavaScript.info", "https://javascript.info/types", "Covers every primitive type and typeof behavior cleanly."),
      makeDoc("js1-2-mdn", "MDN — JavaScript Data Types & Structures", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Data_structures", "Official specification-aligned reference for primitives and coercion."),
      DIRECT_RESOURCES.jsTutor,
    ],
    exercises: [
      { title: "Type Conversion Practice", description: "Test explicit conversions using Number(), String(), and Boolean().", level: "Easy", topic: "Data Types", url: "https://www.w3schools.com/js/js_type_conversion.asp" },
      { title: "Exercism — Lasagna & Numbers", description: "Solve beginner type & arithmetic challenges on Exercism.", level: "Easy", topic: "Data Types", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js1-3": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["arithmetic", "comparison", "logical", "nullish", "optional chaining", "==="],
    outcomes: [
      "Choose strict equality (===) over loose equality (==) and explain why == causes bugs.",
      "Use logical short-circuiting (&&, ||) and nullish coalescing (??) for safe default values.",
      "Safely access nested properties using optional chaining (?.) without runtime crashes.",
      "Apply compound assignment, remainder (%), and increment operators predictably.",
    ],
    checklist: [
      "I can explain the difference between || and ?? when values are 0 or empty string.",
      "I always use === and !== instead of == and !=.",
      "I can trace operator precedence in combined arithmetic and logical expressions.",
      "I can safely guard nested object reads with optional chaining (?.).",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.abdelrahmanJsPlaylist],
    mainEn: [
      makeDoc("js1-3-jsinfo", "JavaScript.info — Basic Operators & Maths", "JavaScript.info", "https://javascript.info/operators", "Explains unary, binary, assignment, and precedence rules clearly."),
      makeDoc("js1-3-mdn", "MDN — Expressions and Operators", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Expressions_and_operators", "Complete reference including nullish coalescing and optional chaining."),
    ],
    exercises: [
      { title: "Operators Drill", description: "Practice arithmetic, comparison, and logical operator expressions.", level: "Easy", topic: "Operators", url: "https://www.w3schools.com/js/exercise_js.asp" },
      { title: "8 kyu Logic Challenges", description: "Solve fundamental operator and expression katas.", level: "Easy", topic: "Operators", url: "https://www.codewars.com/" },
    ],
  },
  "js1-4": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["if", "else", "switch", "ternary", "control flow"],
    outcomes: [
      "Structure clear branching logic with if, else if, and else without deep nesting.",
      "Use early returns (guard clauses) to keep conditional code readable.",
      "Choose between switch statements (strict === matching) and lookup objects.",
      "Write concise single-level ternary expressions for simple value selection.",
    ],
    checklist: [
      "I can write multi-branch conditions without redundant checks.",
      "I know that switch uses strict equality (===) and requires break.",
      "I avoid nested ternaries that hurt readability.",
      "I can flatten nested if-blocks using guard clauses.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js1-4-jsinfo", "JavaScript.info — Conditional Branching", "JavaScript.info", "https://javascript.info/ifelse", "Covers if/else, truthy conversion, and ternary operator best practices."),
      makeDoc("js1-4-mdn", "MDN — Control Flow and Error Handling", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Control_flow_and_error_handling", "Official guide on block statements, conditionals, and switch."),
    ],
    exercises: [
      { title: "Conditionals & Switch Tasks", description: "Build grade calculators and multi-branch logic flows.", level: "Easy", topic: "Conditions", url: "https://www.w3schools.com/js/js_if_else.asp" },
      { title: "Condition Logic on Exercism", description: "Solve real conditional business rules with unit tests.", level: "Easy", topic: "Conditions", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js1-5": {
    difficulty: "Beginner",
    studyTime: "40 min",
    keywords: ["for", "while", "do while", "break", "continue", "nested loop"],
    outcomes: [
      "Choose the right loop (for, while, do...while, for...of) based on whether iterations are known.",
      "Control iteration flow precisely using break and continue without infinite loops.",
      "Trace nested loops step by step and count total iterations.",
      "Iterate over ranges, accumulate sums, and search for matching items.",
    ],
    checklist: [
      "I can trace a for loop initialization, condition, body, and update step by step.",
      "I know when while is clearer than for.",
      "I can avoid off-by-one (< vs <=) boundary mistakes.",
      "I can explain what break and continue do inside nested loops.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.abdelrahmanJsPlaylist],
    mainEn: [
      makeDoc("js1-5-jsinfo", "JavaScript.info — Loops: while and for", "JavaScript.info", "https://javascript.info/while-for", "Visualizes loop execution order, break/continue, and labels."),
      makeDoc("js1-5-mdn", "MDN — Loops and Iteration", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Loops_and_iteration", "Covers for, while, do...while, for...of, and for...in."),
      DIRECT_RESOURCES.jsTutor,
    ],
    exercises: [
      { title: "Loop Pattern Exercises", description: "Write loops to sum ranges, filter numbers, and print patterns.", level: "Easy", topic: "Loops", url: "https://www.w3schools.com/js/js_loop_for.asp" },
      { title: "Codewars Loops Practice", description: "Practice iteration and accumulator problems.", level: "Easy", topic: "Loops", url: "https://www.codewars.com/" },
    ],
  },
  "js1-6": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["declaration", "expression", "arrow function", "parameters", "return", "default"],
    outcomes: [
      "Compare function declarations, function expressions, and arrow functions.",
      "Distinguish parameters from arguments and configure default parameter values.",
      "Explain why return stops function execution immediately and returns undefined if omitted.",
      "Break repetitive tasks into small, single-responsibility reusable functions.",
    ],
    checklist: [
      "I can write the same function as a declaration, expression, and arrow function.",
      "I know the difference between console.log inside a function and returning a value.",
      "I can use default parameters cleanly without manual undefined checks.",
      "I can compose two small functions together to solve a larger task.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js1-6-jsinfo", "JavaScript.info — Functions Basics", "JavaScript.info", "https://javascript.info/function-basics", "Teaches naming, local variables, parameters, and clean return values."),
      makeDoc("js1-6-mdn", "MDN — Functions Guide", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions", "Authoritative guide covering declarations, expressions, and arrows."),
      DIRECT_RESOURCES.netNinjaJsPlaylist,
    ],
    exercises: [
      { title: "Function Composition Drill", description: "Write pure helper functions with clear inputs and return values.", level: "Easy", topic: "Functions", url: "https://exercism.org/tracks/javascript" },
      { title: "Codewars 8 kyu Functions", description: "Solve bite-sized function problems and compare community solutions.", level: "Easy", topic: "Functions", url: "https://www.codewars.com/" },
    ],
  },

  // --- JavaScript Level 2 ---
  "js2-1": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["array", "push", "pop", "shift", "unshift", "slice", "splice", "index"],
    outcomes: [
      "Create, read, and update elements using zero-based indexing and .at(-1).",
      "Distinguish mutating methods (push, pop, splice) from non-mutating ones (slice, concat).",
      "Iterate over arrays safely with for, for...of, and length bounds.",
      "Explain why copying an array via assignment shares the same reference.",
    ],
    checklist: [
      "I know the difference between slice (non-mutating) and splice (mutating).",
      "I can add/remove items from both ends of an array.",
      "I understand why push/pop are faster than shift/unshift.",
      "I can safely clone an array before mutating it.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js2-1-jsinfo", "JavaScript.info — Arrays", "JavaScript.info", "https://javascript.info/array", "Explains array internals, queue/stack operations, and performance."),
      makeDoc("js2-1-mdn", "MDN — Array Reference", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array", "Complete documentation of all Array instance and static methods."),
      DIRECT_RESOURCES.visualgoArray,
    ],
    exercises: [
      { title: "Contains Duplicate", description: "Check if any value appears at least twice in an array.", level: "Easy", topic: "Arrays", url: "https://leetcode.com/problems/contains-duplicate/" },
      { title: "Array Operations on Exercism", description: "Practice indexing, slicing, and transforming arrays.", level: "Easy", topic: "Arrays", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js2-2": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["object", "properties", "methods", "keys", "values", "entries", "reference"],
    outcomes: [
      "Create and access object properties using dot notation vs dynamic bracket notation.",
      "Iterate cleanly over objects using Object.keys, Object.values, and Object.entries.",
      "Explain reference equality ({} !== {}) and mutate nested objects safely.",
      "Use computed property names and property shorthand syntax.",
    ],
    checklist: [
      "I know when bracket notation obj[key] is required instead of dot notation.",
      "I can convert an object into [key, value] pairs with Object.entries.",
      "I understand why two separate objects with identical keys are not === equal.",
      "I can read and update nested object structures safely.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js2-2-jsinfo", "JavaScript.info — Objects", "JavaScript.info", "https://javascript.info/object", "Thorough walkthrough of properties, in operator, and for..in loops."),
      makeDoc("js2-2-mdn", "MDN — Working with Objects", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Working_with_objects", "Official guide to object creation, properties, and methods."),
      DIRECT_RESOURCES.jsTutor,
    ],
    exercises: [
      { title: "Nested Object Lookup", description: "Build and query nested configuration objects dynamically.", level: "Easy", topic: "Objects", url: "https://exercism.org/tracks/javascript" },
      { title: "Object Iteration Challenges", description: "Transform object keys and values in JavaScript katas.", level: "Medium", topic: "Objects", url: "https://www.codewars.com/" },
    ],
  },
  "js2-3": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["string", "slice", "split", "trim", "includes", "template literals", "immutable"],
    outcomes: [
      "Understand string immutability and why string methods always return new strings.",
      "Search, slice, split, trim, and normalize strings using built-in methods.",
      "Build clean multi-line and interpolated strings with template literals.",
      "Combine split, array methods, and join to transform text data.",
    ],
    checklist: [
      "I remember that strings cannot be mutated in-place (str[0] = 'X' fails silently).",
      "I can use includes, startsWith, indexOf, slice, and replaceAll fluently.",
      "I can normalize user input with trim() and toLowerCase().",
      "I can reverse or tokenize strings using split and join.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js2-3-jsinfo", "JavaScript.info — Strings", "JavaScript.info", "https://javascript.info/string", "Explains UTF-16 indexing, immutability, searching, and slicing."),
      makeDoc("js2-3-mdn", "MDN — String Reference", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String", "Complete String method reference with interactive examples."),
    ],
    exercises: [
      { title: "Valid Anagram", description: "Compare character composition between two strings cleanly.", level: "Easy", topic: "Strings", url: "https://leetcode.com/problems/valid-anagram/" },
      { title: "String Manipulation Katas", description: "Solve text formatting and parsing exercises.", level: "Easy", topic: "Strings", url: "https://www.codewars.com/" },
    ],
  },
  "js2-4": {
    difficulty: "Intermediate",
    studyTime: "55 min",
    keywords: ["map", "filter", "reduce", "find", "some", "every", "forEach", "sort"],
    outcomes: [
      "Choose between map, filter, find, some, every, and forEach based on desired return value.",
      "Aggregate arrays into totals, objects, or grouped maps using reduce.",
      "Write numeric comparators (a, b) => a - b and remember that sort() mutates in place.",
      "Chain filter and map pipelines cleanly without mutating source data.",
    ],
    checklist: [
      "I never use map() when I don't need the returned array (I use forEach or for..of).",
      "I know why [10, 2, 1].sort() gives [1, 10, 2] without a comparator.",
      "I can write a reduce() callback with an explicit initial value.",
      "I can explain the difference between find() and filter().",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.abdelrahmanJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js2-4-jsinfo", "JavaScript.info — Array Methods", "JavaScript.info", "https://javascript.info/array-methods", "Master reference for map, filter, reduce, sort, splice, and more."),
      makeDoc("js2-4-mdn", "MDN — Array.prototype.reduce()", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reduce", "Step-by-step trace tables showing accumulator and currentValue."),
      DIRECT_RESOURCES.netNinjaJsPlaylist,
    ],
    exercises: [
      { title: "Data Pipeline Refactor", description: "Convert imperative for-loops into declarative filter + map + reduce chains.", level: "Medium", topic: "Array Methods", url: "https://exercism.org/tracks/javascript" },
      { title: "Array Transformation Katas", description: "Solve real-world array aggregation problems.", level: "Medium", topic: "Array Methods", url: "https://www.codewars.com/" },
    ],
  },
  "js2-5": {
    difficulty: "Intermediate",
    studyTime: "35 min",
    keywords: ["destructuring", "spread", "rest", "es6", "unpacking"],
    outcomes: [
      "Unpack nested arrays and objects cleanly with renaming and default values.",
      "Distinguish spread (...) in calls/literals from rest (...) in parameters/destructuring.",
      "Clone and merge objects or arrays immutably using spread syntax.",
      "Destructure function option objects directly in parameter signatures.",
    ],
    checklist: [
      "I can explain when ... is the spread operator vs the rest parameter.",
      "I can rename destructured object properties (const { name: userName } = user).",
      "I know that spread creates a shallow copy, not a deep copy.",
      "I can extract head and tail from an array using [first, ...rest].",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      DIRECT_RESOURCES.wdsDestructuring,
      makeDoc("js2-5-jsinfo", "JavaScript.info — Destructuring Assignment", "JavaScript.info", "https://javascript.info/destructuring-assignment", "Covers array/object destructuring, defaults, nested patterns, and smart params."),
      makeDoc("js2-5-mdn", "MDN — Spread Syntax (...)", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Spread_syntax", "Official documentation for spread in arrays, objects, and calls."),
    ],
    exercises: [
      { title: "Destructuring & Immutable Updates", description: "Practice updating nested state objects immutably with spread.", level: "Easy", topic: "ES6 Syntax", url: "https://exercism.org/tracks/javascript" },
      { title: "Rest Parameter Utilities", description: "Build variadic helper functions using rest parameters.", level: "Medium", topic: "ES6 Syntax", url: "https://www.codewars.com/" },
    ],
  },
  "js2-6": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["set", "map", "shallow copy", "deep copy", "structuredClone", "reference"],
    outcomes: [
      "Use Set for O(1) uniqueness checks and deduplicating arrays cleanly.",
      "Choose Map over plain Objects when keys are non-strings or insertion order matters.",
      "Contrast reference assignment, shallow copy (spread/Object.assign), and deep copy (structuredClone).",
      "Trace shared object mutations to avoid subtle state bugs.",
    ],
    checklist: [
      "I can deduplicate an array using [...new Set(arr)].",
      "I know how Map's .set(), .get(), .has(), and .size work.",
      "I can explain why mutating a nested object inside a shallow copy affects the original.",
      "I know when to use structuredClone() for deep cloning.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js2-6-jsinfo", "JavaScript.info — Map and Set", "JavaScript.info", "https://javascript.info/map-set", "Detailed guide comparing Map vs Object and Set uniqueness."),
      makeDoc("js2-6-mdn", "MDN — Map Reference", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map", "Official documentation for Map methods and performance guarantees."),
      DIRECT_RESOURCES.visualgoHash,
    ],
    exercises: [
      { title: "Two Sum with Map", description: "Use a JavaScript Map for O(n) complement lookup.", level: "Easy", topic: "Map & References", url: "https://leetcode.com/problems/two-sum/" },
      { title: "Contains Duplicate with Set", description: "Deduplicate and detect repeats using Set.", level: "Easy", topic: "Set", url: "https://leetcode.com/problems/contains-duplicate/" },
    ],
  },

  // --- JavaScript Level 3 ---
  "js3-1": {
    difficulty: "Intermediate",
    studyTime: "40 min",
    keywords: ["execution context", "call stack", "memory heap", "creation phase", "stack overflow"],
    outcomes: [
      "Trace the two phases of an Execution Context: Creation (memory allocation) and Execution.",
      "Simulate the Call Stack (LIFO) as functions are invoked and return.",
      "Explain why infinite recursion triggers a RangeError: Maximum call stack size exceeded.",
      "Understand the difference between the Call Stack (primitives/frames) and the Heap (objects).",
    ],
    checklist: [
      "I can draw the Call Stack state for nested function calls.",
      "I understand what happens during the Creation Phase before line 1 executes.",
      "I can explain what causes a Stack Overflow error.",
      "I can trace synchronous code execution using JavaScript Tutor.",
    ],
    mainAr: [DIRECT_RESOURCES.hsoubJsArticles, DIRECT_RESOURCES.elzeroJsPlaylist],
    mainEn: [
      makeDoc("js3-1-mdn", "MDN — JavaScript Execution Model", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model", "Official model covering agents, stack frames, and heap."),
      DIRECT_RESOURCES.jsTutor,
      DIRECT_RESOURCES.jsv9000,
    ],
    exercises: [
      { title: "Call Stack Trace Challenge", description: "Step through nested function calls in JavaScript Tutor and predict stack order.", level: "Medium", topic: "Call Stack", url: "https://pythontutor.com/javascript.html" },
      { title: "JS Execution Order Quiz", description: "Test your mental model on Lydia Hallie's JS questions.", level: "Medium", topic: "Execution Context", url: "https://github.com/lydiahallie/javascript-questions" },
    ],
  },
  "js3-2": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["scope", "lexical scope", "hoisting", "closures", "tdz"],
    outcomes: [
      "Trace variable lookup up the lexical scope chain from inner to outer environments.",
      "Explain how hoisting differs for function declarations, var, and let/const (TDZ).",
      "Explain how a closure retains access to its outer lexical environment after the outer function returns.",
      "Identify classic closure pitfalls (such as var inside a for loop) and build private state.",
    ],
    checklist: [
      "I can explain why a closure remembers variables even after the parent function finishes.",
      "I can predict the output of var vs let inside loops with callbacks.",
      "I can write a counter or memoize factory function using a closure.",
      "I understand why lexical scope is determined by where code is written, not called.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      DIRECT_RESOURCES.wdsClosures,
      makeDoc("js3-2-jsinfo", "JavaScript.info — Variable Scope & Closure", "JavaScript.info", "https://javascript.info/closure", "Visualizes Lexical Environments step by step with diagrams."),
      makeDoc("js3-2-mdn", "MDN — Closures", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures", "Covers practical closure use cases, encapsulation, and memory notes."),
    ],
    exercises: [
      { title: "Closure Counter & Once Factory", description: "Implement makeCounter() and once(fn) using closures.", level: "Medium", topic: "Closures", url: "https://github.com/lydiahallie/javascript-questions" },
      { title: "Scope & Hoisting Diagnostics", description: "Step through closure environments in JS Tutor.", level: "Medium", topic: "Scope & Closures", url: "https://pythontutor.com/javascript.html" },
    ],
  },
  "js3-3": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["this", "call", "apply", "bind", "context", "arrow function"],
    outcomes: [
      "Determine the value of this across 4 binding rules: default, implicit, explicit, and new.",
      "Explain why arrow functions inherit lexical this from their enclosing scope instead of binding their own.",
      "Borrow or lock function context explicitly using call, apply, and bind.",
      "Fix lost-context bugs when passing object methods as event callbacks.",
    ],
    checklist: [
      "I can predict what `this` points to in a method call vs a standalone function call.",
      "I know why arrow functions should not be used as object methods needing dynamic `this`.",
      "I can distinguish call (comma args), apply (array args), and bind (returns new function).",
      "I can fix a broken callback using .bind(obj) or a wrapper arrow function.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js3-3-jsinfo", "JavaScript.info — Object Methods & this", "JavaScript.info", "https://javascript.info/object-methods", "Explains dynamic `this` evaluation and arrow function `this` cleanly."),
      makeDoc("js3-3-mdn", "MDN — The `this` Keyword", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this", "Authoritative reference covering strict mode, classes, and callbacks."),
    ],
    exercises: [
      { title: "Context Binding Quiz", description: "Predict `this` outputs across strict mode, arrow functions, and bind.", level: "Medium", topic: "this Binding", url: "https://github.com/lydiahallie/javascript-questions" },
      { title: "Custom Bind Practice", description: "Practice call/apply/bind on Exercism JS track.", level: "Medium", topic: "Explicit Binding", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js3-4": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["prototype", "class", "inheritance", "extends", "super", "constructor"],
    outcomes: [
      "Trace property lookup along the [[Prototype]] chain up to Object.prototype and null.",
      "Understand that ES6 classes are clean syntax built on top of prototypal inheritance.",
      "Use constructor, extends, super, getters/setters, and private fields (#field).",
      "Avoid putting shared methods inside constructor bodies where every instance duplicates them.",
    ],
    checklist: [
      "I can trace how obj.toString() resolves via the prototype chain.",
      "I can build a class hierarchy using extends and super().",
      "I know the difference between instance properties and prototype/static methods.",
      "I understand Object.create() and how prototypes link objects.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js3-4-jsinfo", "JavaScript.info — Prototypal Inheritance", "JavaScript.info", "https://javascript.info/prototype-inheritance", "Deep, visual breakdown of [[Prototype]], __proto__, and inheritance."),
      makeDoc("js3-4-mdn", "MDN — Inheritance & the Prototype Chain", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Inheritance_and_the_prototype_chain", "Official guide to prototypes, constructors, and class syntax."),
    ],
    exercises: [
      { title: "OOP Class Hierarchy", description: "Model classes with inheritance and private fields on Exercism.", level: "Medium", topic: "Classes & Prototypes", url: "https://exercism.org/tracks/javascript" },
      { title: "Prototype Chain Questions", description: "Test prototype lookup rules with interactive quiz questions.", level: "Medium", topic: "Prototypes", url: "https://github.com/lydiahallie/javascript-questions" },
    ],
  },
  "js3-5": {
    difficulty: "Intermediate",
    studyTime: "30 min",
    keywords: ["modules", "esm", "import", "export", "default", "named export"],
    outcomes: [
      "Split large codebases into focused ES Modules using named and default exports.",
      "Know when to use named imports ({ fn }) vs default imports vs namespace imports (* as).",
      "Understand that ES Modules run in strict mode automatically and evaluate once.",
      "Distinguish ES Modules (import/export) from Node's CommonJS (require/module.exports).",
    ],
    checklist: [
      "I can export multiple utilities with named exports and import them selectively.",
      "I understand why ES modules keep top-level variables scoped to the file.",
      "I know how to avoid circular dependency pitfalls between modules.",
      "I can configure <script type='module'> or package.json type: module.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js3-5-jsinfo", "JavaScript.info — Modules Introduction", "JavaScript.info", "https://javascript.info/modules-intro", "Covers module scope, strict mode, single evaluation, and browser loading."),
      makeDoc("js3-5-mdn", "MDN — JavaScript Modules Guide", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules", "Complete guide to import/export syntax, dynamic import(), and CORS."),
    ],
    exercises: [
      { title: "Modularize a Utility Library", description: "Split math, formatting, and validation helpers across ES modules.", level: "Easy", topic: "ES Modules", url: "https://exercism.org/tracks/javascript" },
    ],
  },
  "js3-6": {
    difficulty: "Intermediate",
    studyTime: "60 min",
    keywords: ["callbacks", "promises", "async", "await", "fetch", "try catch", "promise.all"],
    outcomes: [
      "Explain the three Promise states (pending, fulfilled, rejected) and chaining with .then/.catch.",
      "Refactor nested callbacks into clean async/await functions with try/catch/finally.",
      "Run independent async requests concurrently using Promise.all and Promise.allSettled.",
      "Handle HTTP errors properly (checking response.ok with fetch).",
    ],
    checklist: [
      "I know that an async function always returns a Promise.",
      "I never accidentally await independent requests sequentially when Promise.all fits.",
      "I always handle rejected promises with try/catch or .catch().",
      "I can wrap a callback API (like setTimeout) inside new Promise().",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPromiseVideo, DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      DIRECT_RESOURCES.wdsPromises,
      DIRECT_RESOURCES.wdsAsyncAwait,
      makeDoc("js3-6-jsinfo", "JavaScript.info — Promises, Async/Await", "JavaScript.info", "https://javascript.info/async", "Full async chapter covering Promises, chaining, error handling, and async/await."),
      makeDoc("js3-6-mdn", "MDN — Using Promises", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises", "Official guide to Promise guarantees, composition, and error propagation."),
    ],
    exercises: [
      { title: "Async Data Fetcher", description: "Practice async/await, error handling, and Promise.all.", level: "Medium", topic: "Async JS", url: "https://exercism.org/tracks/javascript" },
      { title: "Promise Output Challenges", description: "Predict execution order of Promise chains and async functions.", level: "Medium", topic: "Promises", url: "https://github.com/lydiahallie/javascript-questions" },
    ],
  },
  "js3-7": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["event loop", "microtask", "macrotask", "task queue", "call stack", "setTimeout"],
    outcomes: [
      "Explain how the Call Stack, Web/Node APIs, Microtask Queue, and Macrotask Queue interact.",
      "Predict why Promise.then callbacks (microtasks) always run before setTimeout(..., 0) (tasks).",
      "Diagnose UI freezes caused by long-running synchronous code blocking the Event Loop.",
      "Trace mixed synchronous, Promise, and timer execution orders accurately.",
    ],
    checklist: [
      "I can explain why microtasks drain completely before the next macrotask runs.",
      "I understand why setTimeout(fn, 0) does not execute immediately.",
      "I can predict the console output of mixed sync + Promise + setTimeout snippets.",
      "I have simulated async execution in JS Visualizer 9000 or Loupe.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      DIRECT_RESOURCES.philipEventLoop,
      DIRECT_RESOURCES.jsv9000,
      DIRECT_RESOURCES.loupe,
      makeDoc("js3-7-jsinfo", "JavaScript.info — Event Loop: Microtasks & Macrotasks", "JavaScript.info", "https://javascript.info/event-loop", "Clear architectural breakdown of tasks, microtasks, and rendering."),
    ],
    exercises: [
      { title: "Event Loop Visualizer Lab", description: "Run mixed Promise + setTimeout snippets inside JSV9000 and verify order.", level: "Medium", topic: "Event Loop", url: "https://www.jsv9000.app" },
      { title: "Event Loop Interview Quiz", description: "Test microtask vs macrotask output predictions.", level: "Hard", topic: "Event Loop", url: "https://github.com/lydiahallie/javascript-questions" },
    ],
  },

  // --- JavaScript Level 4 ---
  "js4-1": {
    difficulty: "Advanced",
    studyTime: "40 min",
    keywords: ["higher-order functions", "callbacks", "currying", "composition", "first-class"],
    outcomes: [
      "Explain what makes functions first-class citizens in JavaScript.",
      "Write higher-order functions that accept callbacks or return customized functions.",
      "Implement practical utilities like debounce, throttle, memoize, or pipe.",
      "Apply partial application and currying when composing reusable logic.",
    ],
    checklist: [
      "I can write my own simplified myMap or myFilter higher-order function.",
      "I can implement a reusable memoize(fn) wrapper using closures.",
      "I understand how function composition chains single-purpose functions.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js4-1-mdn", "MDN — First-class Functions", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Glossary/First-class_Function", "Core definition and patterns for treating functions as values."),
      DIRECT_RESOURCES.eloquentJsBook,
    ],
    exercises: [
      { title: "Implement Custom Map/Filter/Reduce", description: "Rebuild array HOFs from scratch to master callback design.", level: "Medium", topic: "Higher-Order Functions", url: "https://eloquentjavascript.net/05_higher_order.html" },
    ],
  },
  "js4-2": {
    difficulty: "Advanced",
    studyTime: "40 min",
    keywords: ["iterators", "generators", "Symbol.iterator", "yield", "lazy evaluation"],
    outcomes: [
      "Implement the Iteration Protocol ([Symbol.iterator] + next() -> { value, done }).",
      "Write generator functions (function*) using yield for lazy, on-demand sequences.",
      "Consume custom iterables seamlessly with for...of and spread syntax.",
      "Understand when lazy iteration saves memory over building giant arrays.",
    ],
    checklist: [
      "I can make a plain object iterable by implementing [Symbol.iterator].",
      "I understand how yield pauses and resumes generator execution.",
      "I can generate an infinite ID or Fibonacci sequence safely with a generator.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroJsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      makeDoc("js4-2-jsinfo", "JavaScript.info — Generators", "JavaScript.info", "https://javascript.info/generators", "Explains yield, generator composition, and async iteration clearly."),
      makeDoc("js4-2-mdn", "MDN — Iterators and Generators", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Iterators_and_generators", "Complete reference for custom iterables and generator state."),
    ],
    exercises: [
      { title: "Custom Range Iterable", description: "Build a lazy range(start, end) generator usable in for..of.", level: "Medium", topic: "Generators", url: "https://javascript.info/generators" },
    ],
  },
  "js4-3": {
    difficulty: "Advanced",
    studyTime: "35 min",
    keywords: ["weakmap", "weakset", "symbol", "garbage collection"],
    outcomes: [
      "Explain why WeakMap/WeakSet keys must be objects and why they don't prevent garbage collection.",
      "Store private metadata or DOM caches in WeakMap without causing memory leaks.",
      "Create collision-free unique property keys with Symbol and well-known Symbols.",
      "Understand why WeakMap and WeakSet are intentionally not iterable.",
    ],
    checklist: [
      "I know when WeakMap is safer than Map for caching object metadata.",
      "I understand why Symbol properties are skipped by for..in and JSON.stringify.",
      "I can attach metadata to an object without mutating its visible keys.",
    ],
    mainAr: [DIRECT_RESOURCES.hsoubJsWiki, DIRECT_RESOURCES.elzeroJsPlaylist],
    mainEn: [
      makeDoc("js4-3-jsinfo", "JavaScript.info — WeakMap and WeakSet", "JavaScript.info", "https://javascript.info/weakmap-weakset", "Demonstrates object-key weak references and real caching examples."),
      makeDoc("js4-3-mdn", "MDN — Symbol Reference", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Symbol", "Covers unique symbols, Symbol.for, and well-known symbols."),
    ],
    exercises: [
      { title: "WeakMap Cache Exercise", description: "Implement an object-keyed cache that frees memory automatically.", level: "Medium", topic: "WeakMap & Symbol", url: "https://javascript.info/weakmap-weakset" },
    ],
  },
  "js4-4": {
    difficulty: "Advanced",
    studyTime: "45 min",
    keywords: ["proxy", "reflect", "property descriptors", "defineProperty", "metaprogramming"],
    outcomes: [
      "Inspect and configure writable, enumerable, and configurable property descriptors.",
      "Intercept property reads, writes, and deletions using Proxy traps (get, set, has).",
      "Forward default object behaviors safely inside Proxy traps using Reflect.",
      "Recognize how modern reactivity systems use Proxy under the hood.",
    ],
    checklist: [
      "I can make an object property read-only or non-enumerable via Object.defineProperty.",
      "I can build a validating Proxy that rejects invalid property values.",
      "I understand why Reflect pairs cleanly with Proxy traps.",
    ],
    mainAr: [DIRECT_RESOURCES.hsoubJsWiki, DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js4-4-jsinfo", "JavaScript.info — Proxy and Reflect", "JavaScript.info", "https://javascript.info/proxy", "Practical Proxy traps for defaults, validation, and observable objects."),
      makeDoc("js4-4-mdn", "MDN — Meta Programming", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Meta_programming", "Official overview of Proxy, Reflect, and handler traps."),
    ],
    exercises: [
      { title: "Negative Array Indexing Proxy", description: "Create a Proxy wrapper allowing arr[-1] negative indexing.", level: "Hard", topic: "Proxy & Reflect", url: "https://javascript.info/proxy" },
    ],
  },
  "js4-5": {
    difficulty: "Advanced",
    studyTime: "45 min",
    keywords: ["memory", "garbage collection", "memory leaks", "devtools", "performance"],
    outcomes: [
      "Explain reachability-based Mark-and-Sweep garbage collection in JavaScript engines.",
      "Identify top causes of memory leaks: forgotten timers, detached DOM nodes, global refs, closures.",
      "Profile heap snapshots and allocations using Chrome DevTools Memory tab.",
      "Apply practical habits to keep long-running SPAs and Node services leak-free.",
    ],
    checklist: [
      "I can explain reachability vs reference counting in garbage collection.",
      "I remember to clear intervals, event listeners, and AbortControllers on cleanup.",
      "I know how to take a heap snapshot in DevTools to spot retained objects.",
    ],
    mainAr: [DIRECT_RESOURCES.hsoubJsArticles],
    mainEn: [
      makeDoc("js4-5-mdn", "MDN — Memory Management", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Memory_management", "Explains memory lifecycle, mark-and-sweep, and reference leaks."),
      makeDoc("js4-5-chrome", "Chrome DevTools — Fix Memory Problems", "Chrome Developers", "https://developer.chrome.com/docs/devtools/memory-problems", "Hands-on guide to diagnosing memory leaks and detached DOM trees."),
    ],
    exercises: [
      { title: "Memory Leak Audit Checklist", description: "Practice spotting detached listeners and uncleaned timers in sample code.", level: "Medium", topic: "Memory & Performance", url: "https://developer.chrome.com/docs/devtools/memory-problems" },
    ],
  },

  // --- TypeScript Level 1 ---
  "ts1-1": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["typescript", "setup", "tsc", "tsconfig", "playground", "compiler"],
    outcomes: [
      "Explain what static type checking catches at compile time before code ever runs.",
      "Compile TypeScript to JavaScript using tsc and initialize a tsconfig.json.",
      "Test type errors and inspect emitted JavaScript in the TypeScript Playground.",
      "Understand that TypeScript types are erased completely at runtime.",
    ],
    checklist: [
      "I can explain the difference between compile-time type errors and runtime JS errors.",
      "I can initialize and run tsc --init and tsc --watch.",
      "I know how to experiment quickly in the official TypeScript Playground.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist, DIRECT_RESOURCES.elzeroTsPlan],
    mainEn: [
      DIRECT_RESOURCES.moshTsVideo,
      makeDoc("ts1-1-handbook", "TypeScript Handbook — The Basics", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/basic-types.html", "Official intro explaining static type-checking and tsc compiler behavior."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "Playground Type Check Lab", description: "Paste a buggy JS snippet into TS Playground and fix every compiler error.", level: "Easy", topic: "TS Setup", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts1-2": {
    difficulty: "Beginner",
    studyTime: "40 min",
    keywords: ["string", "number", "boolean", "array", "any", "unknown", "void", "never"],
    outcomes: [
      "Annotate primitives, typed arrays (string[]), and readonly arrays accurately.",
      "Explain why `unknown` is type-safe while `any` disables type checking.",
      "Distinguish between `void` (returns nothing) and `never` (never finishes or throws).",
      "Enable strict checks to prevent implicit `any` and unexpected null/undefined bugs.",
    ],
    checklist: [
      "I prefer `unknown` + type narrowing over `any` for untrusted inputs.",
      "I understand when a function returns `void` vs `never`.",
      "I can type arrays of primitives and objects cleanly.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist, DIRECT_RESOURCES.elzeroTsPlan],
    mainEn: [
      DIRECT_RESOURCES.fccTsCourse,
      makeDoc("ts1-2-handbook", "TypeScript Handbook — Everyday Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html", "Official guide to primitives, arrays, any, unions, and aliases."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "Exercism TypeScript Basics", description: "Solve foundational typed exercises with strict compiler checks.", level: "Easy", topic: "Basic Types", url: "https://exercism.org/tracks/typescript" },
    ],
  },
  "ts1-3": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["type inference", "annotations", "contextual typing"],
    outcomes: [
      "Know when TypeScript infers types automatically vs when explicit annotations add clarity.",
      "Understand contextual typing in array callbacks like items.map(item => ...).",
      "Avoid redundant annotations on obvious variable initializations.",
      "Always annotate function parameters explicitly to preserve strict safety.",
    ],
    checklist: [
      "I let TypeScript infer obvious local variables instead of over-annotating.",
      "I explicitly type function parameters and public API return types.",
      "I understand how const vs let changes inferred literal vs widened types.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts1-3-handbook", "TypeScript Docs — Type Inference", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/type-inference.html", "Explains best common type and contextual typing rules."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "Inference vs Annotation Practice", description: "Inspect inferred types by hovering variables in TS Playground.", level: "Easy", topic: "Type Inference", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts1-4": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["functions", "optional parameters", "return type", "call signatures"],
    outcomes: [
      "Type function parameters, optional parameters (?), default parameters, and return types.",
      "Write reusable function type signatures like `(a: number, b: number) => number`.",
      "Type callback arguments passed into higher-order functions.",
      "Understand function overloading basics when input types determine output types.",
    ],
    checklist: [
      "I can type optional and default parameters without compiler warnings.",
      "I can define a reusable function type alias for callbacks.",
      "I know how to type async functions returning Promise<T>.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts1-4-handbook", "TypeScript Handbook — More on Functions", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/functions.html", "Covers function type expressions, call signatures, and optional params."),
      DIRECT_RESOURCES.moshTsVideo,
    ],
    exercises: [
      { title: "Typed Utility Functions", description: "Write strictly typed formatter and filter callbacks on Exercism.", level: "Easy", topic: "Typed Functions", url: "https://exercism.org/tracks/typescript" },
    ],
  },
  "ts1-5": {
    difficulty: "Beginner",
    studyTime: "40 min",
    keywords: ["union", "intersection", "literal types", "type alias"],
    outcomes: [
      "Combine multiple possible types with Union types (string | number) and narrow them safely.",
      "Restrict values to exact options using Literal types ('loading' | 'success' | 'error').",
      "Create readable, reusable Type Aliases (`type Status = ...`) and Intersection types (&).",
      "Model discriminated unions for clean state representation.",
    ],
    checklist: [
      "I can define literal union types instead of generic strings for statuses.",
      "I can narrow a union type using typeof or equality checks before using type-specific methods.",
      "I know how & combines object types into an intersection.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts1-5-handbook", "TypeScript Docs — Union & Literal Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#union-types", "Official explanation of unions, narrowing, type aliases, and literals."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "API State Union Modeling", description: "Model loading, success, and error states with discriminated unions.", level: "Medium", topic: "Union & Literal Types", url: "https://www.typescriptlang.org/play" },
    ],
  },

  // --- TypeScript Level 2 ---
  "ts2-1": {
    difficulty: "Intermediate",
    studyTime: "40 min",
    keywords: ["interface", "object types", "readonly", "optional", "extends"],
    outcomes: [
      "Define structured object contracts using `interface` and `type`.",
      "Mark immutable fields with `readonly` and optional fields with `?`.",
      "Extend existing interfaces (`extends`) and understand declaration merging.",
      "Choose sensibly between `interface` (object shapes/OOP) and `type` (unions/tuples/utilities).",
    ],
    checklist: [
      "I can define nested object interfaces with optional and readonly properties.",
      "I can extend a base interface without duplicating shared properties.",
      "I know the practical differences between interface and type.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts2-1-handbook", "TypeScript Handbook — Object Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/objects.html", "Deep guide on property modifiers, extending types, and index signatures."),
      DIRECT_RESOURCES.traversyTsCourse,
    ],
    exercises: [
      { title: "Domain Data Modeling", description: "Model User, Product, and Order interfaces with readonly IDs.", level: "Easy", topic: "Interfaces", url: "https://exercism.org/tracks/typescript" },
    ],
  },
  "ts2-2": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["classes", "public", "private", "protected", "implements", "abstract"],
    outcomes: [
      "Enforce encapsulation with `public`, `private`, `protected`, and `readonly` modifiers.",
      "Use `implements` to ensure a class fulfills an interface contract.",
      "Use parameter properties in constructors to reduce boilerplate cleanly.",
      "Design shared base contracts with `abstract` classes when appropriate.",
    ],
    checklist: [
      "I understand the visibility difference between private and protected.",
      "I can enforce an interface contract on a class using `implements`.",
      "I know that TS access modifiers check at compile time while #private enforces at runtime.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts2-2-handbook", "TypeScript Handbook — Classes", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/classes.html", "Covers fields, constructors, implements, visibility, and abstract classes."),
      DIRECT_RESOURCES.fccTsCourse,
    ],
    exercises: [
      { title: "BankAccount Class Contract", description: "Implement encapsulated class state with private balance and interface contract.", level: "Medium", topic: "TS Classes", url: "https://exercism.org/tracks/typescript" },
    ],
  },
  "ts2-3": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["generics", "type parameters", "constraints", "extends", "keyof"],
    outcomes: [
      "Write reusable generic functions (`function first<T>(arr: T[]): T | undefined`) that preserve types.",
      "Create generic interfaces and generic API response wrappers (`ApiResponse<T>`).",
      "Restrict generic type parameters using `extends` constraints and `keyof`.",
      "Avoid falling back to `any` when building reusable utilities.",
    ],
    checklist: [
      "I can explain why `<T>` preserves input-to-output type relationships while `any` loses them.",
      "I can write a type-safe `getProperty<T, K extends keyof T>(obj: T, key: K)` helper.",
      "I can constrain a generic type to objects with specific properties.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts2-3-handbook", "TypeScript Handbook — Generics", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/generics.html", "Authoritative guide to generic functions, classes, and constraints."),
      DIRECT_RESOURCES.fccTsCourse,
    ],
    exercises: [
      { title: "Generic Stack & Response Wrapper", description: "Build a type-safe Stack<T> class and generic API helper.", level: "Medium", topic: "Generics", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts2-4": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["enums", "tuples", "narrowing", "type guards", "in", "instanceof", "discriminated unions"],
    outcomes: [
      "Model fixed-length, position-typed arrays using Tuples (`[string, number]`).",
      "Compare TypeScript `enum` vs `as const` union objects and know when each fits.",
      "Narrow union types safely using `typeof`, `in`, `instanceof`, and custom type predicates (`x is T`).",
      "Use exhaustive `never` checks inside switch statements on discriminated unions.",
    ],
    checklist: [
      "I can write a custom type guard function returning `arg is SpecificType`.",
      "I can use discriminated unions with a `kind` or `status` tag cleanly.",
      "I know why `as const` unions are often lighter than runtime enums.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts2-4-handbook", "TypeScript Handbook — Narrowing", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/narrowing.html", "Deep guide on type guards, truthiness narrowing, discriminated unions, and never."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "Exhaustive Union Narrowing", description: "Implement exhaustive shape area calculators using discriminated unions.", level: "Medium", topic: "Narrowing", url: "https://www.typescriptlang.org/play" },
    ],
  },

  // --- TypeScript Level 3 ---
  "ts3-1": {
    difficulty: "Advanced",
    studyTime: "40 min",
    keywords: ["Partial", "Required", "Pick", "Omit", "Record", "ReturnType", "Awaited"],
    outcomes: [
      "Transform existing types cleanly with Partial<T>, Required<T>, and Readonly<T>.",
      "Derive focused DTO types using Pick<T, K> and Omit<T, K> instead of duplicating interfaces.",
      "Build typed dictionary maps with Record<K, V>.",
      "Extract function return and parameter types with ReturnType<T> and Awaited<T>.",
    ],
    checklist: [
      "I can create an UpdateUserDto using Partial<Omit<User, 'id'>>.",
      "I know the difference between Exclude/Extract (for unions) and Pick/Omit (for objects).",
      "I can type lookup tables cleanly with Record<KeyUnion, ValueType>.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts3-1-handbook", "TypeScript Reference — Utility Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/utility-types.html", "Complete official reference with examples for every built-in utility type."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "DTO Type Transformations", description: "Derive Create, Update, and Public User types from a single base interface.", level: "Medium", topic: "Utility Types", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts3-2": {
    difficulty: "Advanced",
    studyTime: "50 min",
    keywords: ["conditional types", "mapped types", "infer", "template literal types"],
    outcomes: [
      "Transform every property of an object type systematically using Mapped Types (`[K in keyof T]`).",
      "Express type-level branching with Conditional Types (`T extends U ? X : Y`).",
      "Extract inner types (such as Promise payloads or array elements) using `infer`.",
      "Understand how built-in utilities like Partial and ReturnType are implemented.",
    ],
    checklist: [
      "I can read and write a basic mapped type adding readonly or optional modifiers.",
      "I understand how `T extends U ? A : B` distributes over union types.",
      "I can use `infer R` inside a conditional type to unwrap a Promise or array.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts3-2-cond", "TypeScript Handbook — Conditional Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/conditional-types.html", "Covers conditional logic, distributive unions, and the infer keyword."),
      makeDoc("ts3-2-mapped", "TypeScript Handbook — Mapped Types", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/2/mapped-types.html", "Covers mapping modifiers and key remapping with `as`."),
    ],
    exercises: [
      { title: "Rebuild Partial & Readonly", description: "Implement MyPartial<T> and UnwrapPromise<T> from scratch in TS Playground.", level: "Hard", topic: "Advanced Types", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts3-3": {
    difficulty: "Advanced",
    studyTime: "35 min",
    keywords: ["modules", "import type", "declaration files", "d.ts", "namespaces"],
    outcomes: [
      "Use `import type` and `export type` so type-only imports are erased cleanly.",
      "Read and write `.d.ts` declaration files for untyped JavaScript modules.",
      "Understand why modern ES Modules are preferred over legacy TypeScript Namespaces.",
      "Configure `@types/*` packages for third-party libraries.",
    ],
    checklist: [
      "I use `import type` when importing interfaces or types only.",
      "I know what a `.d.ts` file does and how DefinitelyTyped (`@types/...`) works.",
      "I prefer ES modules over `namespace` in modern projects.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts3-3-mod", "TypeScript Handbook — Modules", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/modules.html", "Explains ES module resolution, type-only imports, and interop."),
      makeDoc("ts3-3-ns", "TypeScript Docs — Namespaces vs Modules", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/namespaces-and-modules.html", "Explains when namespaces existed and why modules replaced them."),
    ],
    exercises: [
      { title: "Write a .d.ts Declaration", description: "Create type declarations for a plain JS helper module.", level: "Medium", topic: "Modules & Declarations", url: "https://www.typescriptlang.org/play" },
    ],
  },

  // --- TypeScript Level 4 ---
  "ts4-1": {
    difficulty: "Advanced",
    studyTime: "40 min",
    keywords: ["decorators", "metadata", "class decorator", "method decorator"],
    outcomes: [
      "Understand what Decorators are (higher-order functions wrapping classes, methods, or fields).",
      "Distinguish Stage 3 ECMAScript Decorators (TS 5+) from legacy `experimentalDecorators`.",
      "Recognize how frameworks like NestJS and Angular use decorators for routing and DI.",
    ],
    checklist: [
      "I understand when a decorator runs (class definition time vs instance creation).",
      "I know the difference between legacy experimentalDecorators and TS 5 standard decorators.",
      "I can read a NestJS/Angular decorated class and understand what each decorator annotates.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist],
    mainEn: [
      makeDoc("ts4-1-dec", "TypeScript Handbook — Decorators", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/decorators.html", "Official documentation of decorator factories, evaluation order, and metadata."),
      DIRECT_RESOURCES.tsPlayground,
    ],
    exercises: [
      { title: "Log Method Decorator", description: "Build a simple decorator that logs method calls and arguments.", level: "Hard", topic: "Decorators", url: "https://www.typescriptlang.org/play" },
    ],
  },
  "ts4-2": {
    difficulty: "Advanced",
    studyTime: "40 min",
    keywords: ["tsconfig", "strict", "target", "moduleResolution", "noUncheckedIndexedAccess"],
    outcomes: [
      "Configure essential tsconfig flags: `strict`, `target`, `module`, `moduleResolution`, `rootDir`, `outDir`.",
      "Understand why `strict: true` (including strictNullChecks) is essential for real projects.",
      "Configure path aliases (`paths`) and `noEmit` when pairing TypeScript with bundlers like Vite.",
    ],
    checklist: [
      "I can set up a production-grade tsconfig.json from scratch.",
      "I understand what `strictNullChecks` and `noUncheckedIndexedAccess` protect against.",
      "I know how `moduleResolution: bundler` differs from `nodenext`.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroTsPlaylist, DIRECT_RESOURCES.elzeroTsPlan],
    mainEn: [
      makeDoc("ts4-2-tsconfig", "TypeScript Official — TSConfig Reference", "TypeScript Official", "https://www.typescriptlang.org/tsconfig/", "Interactive documentation for every single compiler flag in tsconfig.json."),
    ],
    exercises: [
      { title: "Strict Config Migration", description: "Enable strict mode flags in TS Playground and resolve hidden null bugs.", level: "Medium", topic: "tsconfig", url: "https://www.typescriptlang.org/play" },
    ],
  },

  // --- Data Structures Level 1 ---
  "ds1-1": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["big o", "time complexity", "space complexity", "asymptotic", "O(1)", "O(n)", "O(log n)"],
    outcomes: [
      "Measure how runtime and extra memory scale with input size N using Big O notation.",
      "Rank common growth rates: O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2^n).",
      "Analyze nested loops, sequential loops, and halving loops mathematically.",
      "Evaluate space complexity separately from input size (auxiliary space).",
    ],
    checklist: [
      "I can inspect a function with loops and determine its time and space complexity.",
      "I know why constants and lower-order terms are dropped in Big O.",
      "I understand why O(log n) comes from repeatedly halving the search space.",
      "I can weigh time-vs-space tradeoffs (e.g. using a Hash Map to drop O(n²) to O(n)).",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.programmingAdvicesAlg1],
    mainEn: [
      makeDoc("ds1-1-bigo", "Big-O Algorithm Complexity Cheat Sheet", "Big-O Cheat Sheet", "https://www.bigocheatsheet.com/", "Visual complexity growth chart plus operations table for all data structures.", "Articles & Tutorials"),
      makeDoc("ds1-1-gfg", "GeeksforGeeks — Asymptotic Analysis (Big O)", "GeeksforGeeks", "https://www.geeksforgeeks.org/analysis-of-algorithms-set-1-asymptotic-analysis/", "Step-by-step examples showing how to derive time complexity.", "Articles & Tutorials"),
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
    ],
    exercises: [
      { title: "Complexity Drill on Loops", description: "Analyze 5 snippets (single loop, nested, half-step) and write their Big O.", level: "Easy", topic: "Big O", url: "https://www.freecodecamp.org/news/big-o-cheat-sheet-time-complexity-chart/" },
    ],
  },
  "ds1-2": {
    difficulty: "Beginner",
    studyTime: "40 min",
    keywords: ["arrays", "contiguous memory", "random access", "insertion", "deletion"],
    outcomes: [
      "Explain why contiguous memory gives O(1) random access by index.",
      "Understand why inserting or deleting at the start/middle costs O(n) due to shifting.",
      "Distinguish static fixed arrays from dynamic arrays (like JS arrays).",
      "Apply common in-place array traversal and reversal patterns.",
    ],
    checklist: [
      "I know the Big O of read, append, prepend, insert-middle, and search on an array.",
      "I can reverse an array in-place using O(1) extra space.",
      "I understand amortized O(1) push in dynamic arrays.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.hsoubJsWiki],
    mainEn: [
      DIRECT_RESOURCES.visualgoArray,
      makeDoc("ds1-2-programiz", "Programiz — Array Data Structure", "Programiz", "https://www.programiz.com/dsa/array", "Visual memory-slot diagrams showing indexing, insertion, and deletion.", "Articles & Tutorials"),
      DIRECT_RESOURCES.fccDsaJs,
    ],
    exercises: [
      { title: "Maximum Subarray", description: "Solve contiguous subarray optimization on LeetCode.", level: "Medium", topic: "Arrays", url: "https://leetcode.com/problems/maximum-subarray/" },
      { title: "Contains Duplicate", description: "Compare O(n²) brute force vs O(n) Set approach.", level: "Easy", topic: "Arrays", url: "https://leetcode.com/problems/contains-duplicate/" },
    ],
  },
  "ds1-3": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["strings", "character array", "immutability", "palindrome", "anagram"],
    outcomes: [
      "Explain string immutability and why repeated `str += ch` in a loop can cost O(n²).",
      "Use character frequency arrays or Maps to solve anagram and character-count tasks.",
      "Apply two-pointer palindrome and string reversal techniques.",
    ],
    checklist: [
      "I use an array + join('') instead of repeated string concatenation inside heavy loops.",
      "I can check if two strings are anagrams in O(n) time.",
      "I understand ASCII/UTF-16 character codes via charCodeAt().",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("ds1-3-programiz", "Programiz — String Data Structure & Algorithms", "Programiz", "https://www.programiz.com/dsa/string", "Clear introduction to string operations and pattern matching.", "Articles & Tutorials"),
      makeDoc("ds1-3-gfg", "GeeksforGeeks — String Data Structure", "GeeksforGeeks", "https://www.geeksforgeeks.org/string-data-structure/", "Covers string storage, common operations, and interview patterns.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Valid Anagram", description: "Solve string frequency comparison in O(n) time.", level: "Easy", topic: "Strings", url: "https://leetcode.com/problems/valid-anagram/" },
    ],
  },

  // --- Data Structures Level 2 ---
  "ds2-1": {
    difficulty: "Intermediate",
    studyTime: "55 min",
    keywords: ["linked list", "singly", "doubly", "head", "tail", "pointer"],
    outcomes: [
      "Understand node structure (`value` + `next` / `prev`) and non-contiguous memory allocation.",
      "Compare Linked Lists vs Arrays: O(1) head insert/delete vs O(n) random index access.",
      "Implement insertion, deletion, traversal, and reversal on a Singly Linked List.",
      "Use Fast & Slow pointers (Floyd's cycle detection) to find middle nodes or cycles.",
    ],
    checklist: [
      "I can draw pointer updates when inserting or deleting a node without losing the list.",
      "I know when a Doubly Linked List is needed over a Singly Linked List.",
      "I can reverse a Linked List iteratively in O(n) time and O(1) space.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoList,
      makeDoc("ds2-1-programiz", "Programiz — Linked List Data Structure", "Programiz", "https://www.programiz.com/dsa/linked-list", "Visual diagrams of head/next pointers and operations.", "Articles & Tutorials"),
      DIRECT_RESOURCES.fccDsaJs,
    ],
    exercises: [
      { title: "Merge Two Sorted Lists", description: "Splice two sorted linked lists cleanly using dummy node pointers.", level: "Easy", topic: "Linked Lists", url: "https://leetcode.com/problems/merge-two-sorted-lists/" },
    ],
  },
  "ds2-2": {
    difficulty: "Intermediate",
    studyTime: "40 min",
    keywords: ["stack", "lifo", "push", "pop", "peek", "undo", "parentheses"],
    outcomes: [
      "Explain the LIFO (Last-In, First-Out) discipline and O(1) push, pop, and peek.",
      "Implement a Stack cleanly using an array or linked list.",
      "Recognize classic Stack use cases: balanced parentheses, undo/redo, call stack, monotonic stack.",
    ],
    checklist: [
      "I can implement push, pop, peek, and isEmpty from scratch.",
      "I can validate nested brackets ({[]}) using a Stack.",
      "I know how expression evaluation and browser back-history use Stacks.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoList,
      makeDoc("ds2-2-programiz", "Programiz — Stack Data Structure", "Programiz", "https://www.programiz.com/dsa/stack", "Step-by-step LIFO diagrams and implementation walkthrough.", "Articles & Tutorials"),
      DIRECT_RESOURCES.fccDsaJs,
    ],
    exercises: [
      { title: "Valid Parentheses", description: "Classic Stack challenge matching brackets in O(n) time.", level: "Easy", topic: "Stacks", url: "https://leetcode.com/problems/valid-parentheses/" },
    ],
  },
  "ds2-3": {
    difficulty: "Intermediate",
    studyTime: "40 min",
    keywords: ["queue", "fifo", "enqueue", "dequeue", "circular queue", "deque"],
    outcomes: [
      "Explain the FIFO (First-In, First-Out) discipline and why array.shift() is O(n).",
      "Implement an O(1) Queue using a Linked List or head-pointer / Circular Buffer.",
      "Distinguish standard Queue, Circular Queue, and Double-Ended Queue (Deque).",
      "Connect Queues directly to Breadth-First Search (BFS) and task scheduling.",
    ],
    checklist: [
      "I know why a naive JS array queue using shift() degrades to O(n) per dequeue.",
      "I can implement an O(1) Queue using head/tail pointers.",
      "I understand how BFS uses a Queue to process nodes level by level.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoList,
      makeDoc("ds2-3-programiz", "Programiz — Queue Data Structure", "Programiz", "https://www.programiz.com/dsa/queue", "Visual enqueue/dequeue diagrams and circular queue logic.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Build a Pointer-Based Queue", description: "Implement enqueue/dequeue in O(1) without Array.shift() in JS.", level: "Easy", topic: "Queues", url: "https://github.com/trekhleb/javascript-algorithms" },
    ],
  },
  "ds2-4": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["hash table", "hash function", "collision", "chaining", "load factor"],
    outcomes: [
      "Explain how a hash function maps keys into bucket indices for average O(1) lookup.",
      "Understand hash collisions and how Separate Chaining vs Open Addressing resolve them.",
      "Recognize load factor resizing and why worst-case lookup can degrade to O(n).",
      "Use JavaScript Map/Set/Objects effectively to optimize O(n²) loops down to O(n).",
    ],
    checklist: [
      "I can explain how a hash collision happens and two ways to resolve it.",
      "I know average vs worst-case time complexity of Hash Table operations.",
      "I naturally reach for a Hash Map when checking existence or counting frequencies.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoHash,
      makeDoc("ds2-4-programiz", "Programiz — Hash Table Data Structure", "Programiz", "https://www.programiz.com/dsa/hash-table", "Visual explanation of hashing, collisions, and chaining.", "Articles & Tutorials"),
      DIRECT_RESOURCES.fccDsaJs,
    ],
    exercises: [
      { title: "Two Sum", description: "Optimize pair lookup from O(n²) to O(n) using a Hash Map.", level: "Easy", topic: "Hash Tables", url: "https://leetcode.com/problems/two-sum/" },
      { title: "Valid Anagram", description: "Count character frequencies using a Hash Map.", level: "Easy", topic: "Hash Tables", url: "https://leetcode.com/problems/valid-anagram/" },
    ],
  },

  // --- Data Structures Level 3 ---
  "ds3-1": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["recursion", "base case", "recursive case", "call stack", "tree traversal"],
    outcomes: [
      "Structure every recursive function with an explicit Base Case and a smaller Recursive Case.",
      "Trace recursive execution as a Call Stack and as a branching Recursion Tree.",
      "Analyze recursive time complexity (number of nodes in the call tree) and stack space (max depth).",
      "Convert simple linear recursion into iterative loops when stack depth is a concern.",
    ],
    checklist: [
      "I always write and verify the base case before the recursive call.",
      "I can draw the recursion tree for Fibonacci or factorial.",
      "I understand why missing or unreachable base cases cause stack overflow.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.recursionViz,
      makeDoc("ds3-1-jsinfo", "JavaScript.info — Recursion and Stack", "JavaScript.info", "https://javascript.info/recursion", "Traces execution context stack frames during recursion with crystal clarity."),
      makeDoc("ds3-1-gfg", "GeeksforGeeks — Introduction to Recursion", "GeeksforGeeks", "https://www.geeksforgeeks.org/recursion/", "Explains base conditions, direct vs indirect recursion, and stack frames.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Visualize Recursive Calls", description: "Run factorial, Fibonacci, and subset trees in Recursion Visualizer.", level: "Easy", topic: "Recursion", url: "https://recursion.vercel.app/" },
      { title: "Climbing Stairs", description: "Identify the recursive relation before optimizing with DP.", level: "Easy", topic: "Recursion", url: "https://leetcode.com/problems/climbing-stairs/" },
    ],
  },
  "ds3-2": {
    difficulty: "Intermediate",
    studyTime: "55 min",
    keywords: ["trees", "binary tree", "preorder", "inorder", "postorder", "level order"],
    outcomes: [
      "Identify tree terminology: root, parent, child, leaf, depth, height, and subtree.",
      "Traverse Binary Trees in 4 ways: Preorder, Inorder, Postorder (DFS), and Level-order (BFS).",
      "Compute tree height, node count, and invert a Binary Tree recursively.",
    ],
    checklist: [
      "I can trace Preorder, Inorder, and Postorder traversal outputs by hand.",
      "I can compute the height of a binary tree recursively.",
      "I know how Level-order traversal uses a Queue.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoBst,
      DIRECT_RESOURCES.neetcodeTrees,
      makeDoc("ds3-2-programiz", "Programiz — Binary Tree", "Programiz", "https://www.programiz.com/dsa/binary-tree", "Visual guide to binary tree properties and types.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Invert Binary Tree", description: "Recursively swap left and right subtrees cleanly.", level: "Easy", topic: "Binary Trees", url: "https://leetcode.com/problems/invert-binary-tree/" },
    ],
  },
  "ds3-3": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["bst", "binary search tree", "inorder sorted", "balanced"],
    outcomes: [
      "State the BST invariant: left subtree < node < right subtree.",
      "Trace O(h) search, insertion, and deletion (0, 1, or 2 children cases).",
      "Understand why Inorder traversal of a BST produces elements in sorted order.",
      "Recognize why skewed BSTs degrade to O(n) and why balanced trees (AVL/Red-Black) keep O(log n).",
    ],
    checklist: [
      "I can insert and search values in a BST step by step.",
      "I know the 3 cases of BST node deletion (leaf, 1 child, 2 children).",
      "I understand why sorted insertions without balancing turn a BST into a linked list.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoBst,
      makeDoc("ds3-3-programiz", "Programiz — Binary Search Tree", "Programiz", "https://www.programiz.com/dsa/binary-search-tree", "Visualizes BST search, insertion, and all 3 deletion cases.", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeTrees,
    ],
    exercises: [
      { title: "Trace BST Deletion in VisuAlgo", description: "Animate deleting a 2-child node using its inorder successor.", level: "Medium", topic: "BST", url: "https://visualgo.net/en/bst" },
    ],
  },
  "ds3-4": {
    difficulty: "Advanced",
    studyTime: "50 min",
    keywords: ["heap", "priority queue", "min heap", "max heap", "heapify"],
    outcomes: [
      "Understand Min-Heap and Max-Heap invariants and why heaps are stored compactly in arrays.",
      "Calculate parent/child indices (`Math.floor((i-1)/2)`, `2i+1`, `2i+2`).",
      "Trace O(log n) insertion (bubble up) and extract-min/max (heapify down), plus O(1) peek.",
      "Use Priority Queues for Top-K problems, scheduling, and Dijkstra's algorithm.",
    ],
    checklist: [
      "I know the parent and child index formulas for an array-backed Binary Heap.",
      "I know why peek is O(1) while insert and extract are O(log n).",
      "I recognize Top-K largest/smallest problems as natural Priority Queue candidates.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoHeap,
      makeDoc("ds3-4-programiz", "Programiz — Heap Data Structure", "Programiz", "https://www.programiz.com/dsa/heap-data-structure", "Clear diagrams of array-to-tree mapping and heapify steps.", "Articles & Tutorials"),
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
    ],
    exercises: [
      { title: "Build a Min-Heap Class in JS", description: "Implement insert, extractMin, and heapifyUp/Down using an array.", level: "Medium", topic: "Heaps", url: "https://github.com/trekhleb/javascript-algorithms" },
    ],
  },

  // --- Data Structures Level 4 ---
  "ds4-1": {
    difficulty: "Advanced",
    studyTime: "55 min",
    keywords: ["graphs", "vertices", "edges", "adjacency list", "adjacency matrix", "directed"],
    outcomes: [
      "Distinguish directed vs undirected, weighted vs unweighted, and cyclic vs acyclic graphs.",
      "Compare Adjacency List (O(V + E) space) vs Adjacency Matrix (O(V²) space).",
      "Build an Adjacency List cleanly in JavaScript using a Map or object of arrays.",
      "Recognize real-world problems modeled as graphs: networks, dependencies, grids.",
    ],
    checklist: [
      "I know when to choose an Adjacency List over an Adjacency Matrix.",
      "I can build a graph representation from an edge list [[u, v], ...].",
      "I understand why a `visited` Set is mandatory in graphs with cycles.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel, DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoGraph,
      DIRECT_RESOURCES.neetcodeGraphs,
      makeDoc("ds4-1-programiz", "Programiz — Graph Data Structure", "Programiz", "https://www.programiz.com/dsa/graph", "Clear comparison of graph terminology and representations.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Graph Representation Practice", description: "Convert an edge list into an adjacency list and count node degrees.", level: "Medium", topic: "Graphs", url: "https://visualgo.net/en/graphds" },
    ],
  },
  "ds4-2": {
    difficulty: "Advanced",
    studyTime: "45 min",
    keywords: ["trie", "prefix tree", "autocomplete", "word search"],
    outcomes: [
      "Understand how a Trie shares common prefixes across strings to save lookup time.",
      "Implement insert, search, and startsWith in O(L) where L is word length.",
      "Recognize autocomplete, spell-checking, and dictionary prefix queries as Trie problems.",
    ],
    checklist: [
      "I can draw a Trie containing words like 'cat', 'car', and 'card'.",
      "I remember to mark `isEndOfWord` on terminal nodes.",
      "I can implement a TrieNode class using a JS Map or object.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("ds4-2-programiz", "Programiz — Trie Data Structure", "Programiz", "https://www.programiz.com/dsa/trie", "Visual node breakdown showing character edges and end-of-word flags.", "Articles & Tutorials"),
      DIRECT_RESOURCES.usfcaVisualizations,
      DIRECT_RESOURCES.fccDsaJs,
    ],
    exercises: [
      { title: "Interactive Trie Animation", description: "Insert and search prefix words in the USFCA Trie visualizer.", level: "Medium", topic: "Tries", url: "https://www.cs.usfca.edu/~galles/visualization/Algorithms.html" },
    ],
  },
  "ds4-3": {
    difficulty: "Advanced",
    studyTime: "50 min",
    keywords: ["disjoint set", "union find", "path compression", "union by rank"],
    outcomes: [
      "Track connected components and detect cycles in undirected graphs using Union-Find.",
      "Implement `find()` with Path Compression and `union()` with Union by Rank/Size.",
      "Understand why both optimizations together achieve nearly O(1) amortized operations.",
    ],
    checklist: [
      "I can explain what `parent[]` and `rank[]` arrays represent in DSU.",
      "I can trace how path compression flattens the tree during find().",
      "I know how Union-Find detects a cycle when adding an edge (u, v).",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("ds4-3-cp", "CP-Algorithms — Disjoint Set Union", "CP-Algorithms", "https://cp-algorithms.com/data_structures/disjoint_set_union.html", "Gold-standard breakdown of path compression, union by size/rank, and applications."),
      DIRECT_RESOURCES.usfcaVisualizations,
      DIRECT_RESOURCES.neetcodeGraphs,
    ],
    exercises: [
      { title: "Union-Find Connected Components", description: "Implement DSU with path compression in JavaScript.", level: "Hard", topic: "DSU", url: "https://cp-algorithms.com/data_structures/disjoint_set_union.html" },
    ],
  },

  // --- Algorithms Level 1 ---
  "alg1-1": {
    difficulty: "Beginner",
    studyTime: "25 min",
    keywords: ["linear search", "sequential search", "O(n)"],
    outcomes: [
      "Implement Linear Search for unsorted arrays and explain its O(n) worst case.",
      "Identify when Linear Search is the only option (unsorted data or single pass).",
      "Handle not-found sentinel values (-1) and multiple matches cleanly.",
    ],
    checklist: [
      "I know best case O(1), average O(n), and worst case O(n) for Linear Search.",
      "I know why sorting an array just to search once is slower than Linear Search.",
    ],
    mainAr: [DIRECT_RESOURCES.programmingAdvicesAlg1, DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      makeDoc("alg1-1-programiz", "Programiz — Linear Search Algorithm", "Programiz", "https://www.programiz.com/dsa/linear-search", "Clean step-by-step trace and complexity breakdown.", "Articles & Tutorials"),
      DIRECT_RESOURCES.algorithmVisualizer,
    ],
    exercises: [
      { title: "Linear Search Variants", description: "Return first index, last index, or all matching indices in an array.", level: "Easy", topic: "Linear Search", url: "https://www.programiz.com/dsa/linear-search" },
    ],
  },
  "alg1-2": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["binary search", "sorted", "O(log n)", "mid", "lower bound"],
    outcomes: [
      "Explain why Binary Search requires a monotonic/sorted search space to eliminate half each step.",
      "Write bug-free Binary Search (`left <= right`, `mid = left + Math.floor((right - left) / 2)`).",
      "Apply Binary Search to find first/last occurrences and search-on-answer problems.",
    ],
    checklist: [
      "I can write iterative Binary Search without infinite loops or off-by-one bugs.",
      "I understand why `left + Math.floor((right - left) / 2)` avoids integer overflow.",
      "I know why Binary Search runs in O(log n) time and O(1) space.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("alg1-2-programiz", "Programiz — Binary Search Algorithm", "Programiz", "https://www.programiz.com/dsa/binary-search", "Visualizes low, mid, and high pointer updates step by step.", "Articles & Tutorials"),
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      DIRECT_RESOURCES.algorithmVisualizer,
    ],
    exercises: [
      { title: "Binary Search", description: "Implement standard O(log n) target lookup on LeetCode.", level: "Easy", topic: "Binary Search", url: "https://leetcode.com/problems/binary-search/" },
    ],
  },
  "alg1-3": {
    difficulty: "Beginner",
    studyTime: "50 min",
    keywords: ["bubble sort", "selection sort", "insertion sort", "O(n^2)", "in-place", "stable"],
    outcomes: [
      "Trace Bubble, Selection, and Insertion Sort on small arrays by hand.",
      "Explain what makes a sorting algorithm stable and in-place.",
      "Understand why Insertion Sort achieves O(n) on nearly sorted inputs.",
    ],
    checklist: [
      "I can trace one full pass of Bubble, Selection, and Insertion Sort.",
      "I know why all three have O(n²) worst-case time and O(1) space.",
      "I know why Insertion Sort is used inside hybrid sorts for tiny subarrays.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoSorting,
      makeDoc("alg1-3-programiz", "Programiz — Sorting Algorithms Overview", "Programiz", "https://www.programiz.com/dsa/sorting-algorithm", "Compares time/space complexity and stability across classic sorts.", "Articles & Tutorials"),
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
    ],
    exercises: [
      { title: "Animate Basic Sorts", description: "Compare swap counts of Bubble, Selection, and Insertion Sort on VisuAlgo.", level: "Easy", topic: "Basic Sorting", url: "https://visualgo.net/en/sorting" },
    ],
  },
  "alg1-4": {
    difficulty: "Intermediate",
    studyTime: "60 min",
    keywords: ["merge sort", "quick sort", "divide and conquer", "pivot", "O(n log n)"],
    outcomes: [
      "Apply the Divide & Conquer paradigm: divide, solve subproblems recursively, and combine.",
      "Trace Merge Sort's guaranteed O(n log n) time and O(n) merge space.",
      "Trace Quick Sort's partition step, average O(n log n), and worst-case O(n²) pivot risk.",
    ],
    checklist: [
      "I can write the `merge(left, right)` helper for two sorted arrays.",
      "I understand how pivot choice affects Quick Sort performance.",
      "I can compare Merge Sort vs Quick Sort on space, stability, and worst-case guarantees.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.visualgoSorting,
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      makeDoc("alg1-4-programiz", "Programiz — Merge Sort Algorithm", "Programiz", "https://www.programiz.com/dsa/merge-sort", "Visual divide-and-merge tree with full complexity analysis.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Implement Merge Sort in JS", description: "Write recursive mergeSort and trace its call tree.", level: "Medium", topic: "Divide & Conquer", url: "https://github.com/trekhleb/javascript-algorithms" },
    ],
  },

  // --- Algorithms Level 2 ---
  "alg2-1": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["two pointers", "left right", "sorted array", "palindrome", "in-place"],
    outcomes: [
      "Recognize when converging pointers (left/right) or same-direction pointers (slow/fast) apply.",
      "Reduce nested O(n²) pair-checking loops down to O(n) time and O(1) space.",
      "Solve sorted Two Sum, palindrome verification, and in-place deduplication.",
    ],
    checklist: [
      "I can decide whether to move `left++` or `right--` based on a sorted comparison.",
      "I can use slow/fast pointers to remove duplicates in-place.",
      "I know the difference between Two Pointers and Sliding Window.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("alg2-1-gfg", "GeeksforGeeks — Two Pointers Technique", "GeeksforGeeks", "https://www.geeksforgeeks.org/two-pointers-technique/", "Clear examples showing pair sum and pointer movement invariants.", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Valid Palindrome & Pair Sum", description: "Solve classic Two Pointers problems from the NeetCode Roadmap.", level: "Easy", topic: "Two Pointers", url: "https://neetcode.io/roadmap" },
    ],
  },
  "alg2-2": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["sliding window", "subarray", "substring", "fixed window", "variable window"],
    outcomes: [
      "Distinguish Fixed-Size Windows (add right, remove left) from Variable-Size Windows (expand right, shrink left).",
      "Maintain window state (sum, frequency Map, Set) in O(1) per pointer movement.",
      "Explain why a nested `while` loop inside `for` still runs in O(n) amortized time.",
    ],
    checklist: [
      "I can write a fixed-size sliding window for max sum of size K.",
      "I can shrink a variable window until a constraint becomes valid again.",
      "I recognize 'longest/shortest contiguous subarray/substring' as Sliding Window.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("alg2-2-gfg", "GeeksforGeeks — Window Sliding Technique", "GeeksforGeeks", "https://www.geeksforgeeks.org/window-sliding-technique/", "Walks through brute force O(n*k) vs sliding window O(n).", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Sliding Window Track", description: "Practice fixed and dynamic window challenges on NeetCode.", level: "Medium", topic: "Sliding Window", url: "https://neetcode.io/roadmap" },
    ],
  },
  "alg2-3": {
    difficulty: "Intermediate",
    studyTime: "35 min",
    keywords: ["prefix sum", "cumulative sum", "range query", "subarray sum"],
    outcomes: [
      "Build a prefix sum array in O(n) to answer any range sum `[L, R]` in O(1).",
      "Handle index-0 edge cases cleanly using a 1-indexed padded prefix array (`prefix[r+1] - prefix[l]`).",
      "Combine Prefix Sums with a Hash Map to count subarrays equaling target K.",
    ],
    checklist: [
      "I can build `prefix[i]` and compute `sum(L, R)` in O(1) without off-by-one bugs.",
      "I understand why multiple range-sum queries make Prefix Sum far faster than looping.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("alg2-3-gfg", "GeeksforGeeks — Prefix Sum Array & Applications", "GeeksforGeeks", "https://www.geeksforgeeks.org/prefix-sum-array-implementation-applications-competitive-programming/", "Covers 1D prefix sums, range queries, and equilibrium patterns.", "Articles & Tutorials"),
      DIRECT_RESOURCES.algorithmVisualizer,
    ],
    exercises: [
      { title: "Range Sum & Subarray Practice", description: "Solve cumulative sum problems and compare O(n*q) vs O(n + q).", level: "Easy", topic: "Prefix Sum", url: "https://leetcode.com/problemset/" },
    ],
  },
  "alg2-4": {
    difficulty: "Advanced",
    studyTime: "60 min",
    keywords: ["backtracking", "decision tree", "subsets", "permutations", "undo"],
    outcomes: [
      "Model combinatorial problems as a Decision Tree (Choose -> Explore -> Unchoose).",
      "Generate Subsets, Permutations, and Combinations using clean backtracking templates.",
      "Prune invalid branches early to avoid unnecessary exploration.",
    ],
    checklist: [
      "I remember to clone the current path (`[...path]`) when saving a valid result.",
      "I always undo my choice (`path.pop()` or restore visited state) after the recursive call.",
      "I can draw the backtracking decision tree for subsets of [1, 2, 3].",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("alg2-4-programiz", "Programiz — Backtracking Algorithm", "Programiz", "https://www.programiz.com/dsa/backtracking-algorithm", "Visualizes state-space trees and backtracking steps.", "Articles & Tutorials"),
      DIRECT_RESOURCES.recursionViz,
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Subsets & Combinations Tree", description: "Trace backtracking calls on Recursion Visualizer and NeetCode.", level: "Medium", topic: "Backtracking", url: "https://neetcode.io/roadmap" },
    ],
  },

  // --- Algorithms Level 3 ---
  "alg3-1": {
    difficulty: "Advanced",
    studyTime: "60 min",
    keywords: ["bfs", "dfs", "breadth first", "depth first", "shortest path unweighted", "grid"],
    outcomes: [
      "Implement BFS using a Queue to find shortest paths in unweighted graphs.",
      "Implement DFS using Recursion or an explicit Stack for connectivity and cycle detection.",
      "Traverse 2D matrices/grids cleanly using 4-directional offset arrays.",
      "Explain why both BFS and DFS visit every reachable vertex/edge in O(V + E) time.",
    ],
    checklist: [
      "I mark nodes as visited BEFORE pushing to the BFS queue to prevent duplicate visits.",
      "I know when BFS is required (shortest unweighted path) vs when DFS fits (components/paths).",
      "I can traverse a 2D grid safely checking row/col boundaries.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel, DIRECT_RESOURCES.adelNasimDsPlaylist],
    mainEn: [
      DIRECT_RESOURCES.visualgoBfsDfs,
      DIRECT_RESOURCES.neetcodeGraphs,
      makeDoc("alg3-1-programiz", "Programiz — BFS Graph Traversal", "Programiz", "https://www.programiz.com/dsa/graph-bfs", "Step-by-step queue and visited-set animation.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Grid & Graph BFS/DFS", description: "Practice Number of Islands and graph connectivity on NeetCode.", level: "Medium", topic: "BFS & DFS", url: "https://neetcode.io/roadmap" },
    ],
  },
  "alg3-2": {
    difficulty: "Advanced",
    studyTime: "45 min",
    keywords: ["greedy", "optimal choice", "intervals", "sorting"],
    outcomes: [
      "Understand how Greedy algorithms build solutions via locally optimal choices.",
      "Verify with counterexamples when Greedy FAILS (e.g. arbitrary coin denominations) and needs DP instead.",
      "Solve classic greedy patterns: activity/interval scheduling and jump games.",
    ],
    checklist: [
      "I test my greedy idea on tricky counterexamples before trusting it.",
      "I know why sorting is often the first step in greedy interval problems.",
      "I can explain why Coin Change fails with Greedy for coins [1, 3, 4] and target 6.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("alg3-2-programiz", "Programiz — Greedy Algorithm", "Programiz", "https://www.programiz.com/dsa/greedy-algorithm", "Explains greedy choice property and counterexamples clearly.", "Articles & Tutorials"),
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
    ],
    exercises: [
      { title: "Greedy Intervals & Jump Problems", description: "Practice Greedy challenges on NeetCode Roadmap.", level: "Medium", topic: "Greedy", url: "https://neetcode.io/roadmap" },
    ],
  },
  "alg3-3": {
    difficulty: "Advanced",
    studyTime: "75 min",
    keywords: ["dynamic programming", "dp", "memoization", "tabulation", "subproblems"],
    outcomes: [
      "Identify the two DP hallmarks: Overlapping Subproblems and Optimal Substructure.",
      "Solve problems Top-Down (Recursion + Memoization cache) and Bottom-Up (Iterative Tabulation).",
      "Define DP state clearly, write the recurrence transition, and identify base cases.",
      "Optimize 2D or 1D DP space down to O(1) or 1D rolling arrays when possible.",
    ],
    checklist: [
      "I can state what `dp[i]` means in plain words before writing code.",
      "I can convert a slow recursive solution into memoized DP.",
      "I can trace a bottom-up DP table for Climbing Stairs or Coin Change.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      makeDoc("alg3-3-programiz", "Programiz — Dynamic Programming", "Programiz", "https://www.programiz.com/dsa/dynamic-programming", "Contrasts memoization vs tabulation with clear step traces.", "Articles & Tutorials"),
      DIRECT_RESOURCES.recursionViz,
    ],
    exercises: [
      { title: "Climbing Stairs", description: "Compare recursive, memoized, and O(1)-space bottom-up DP.", level: "Easy", topic: "1D DP", url: "https://leetcode.com/problems/climbing-stairs/" },
      { title: "Coin Change", description: "Classic unbounded knapsack DP minimizing coin count.", level: "Medium", topic: "1D DP", url: "https://leetcode.com/problems/coin-change/" },
    ],
  },
  "alg3-4": {
    difficulty: "Advanced",
    studyTime: "65 min",
    keywords: ["dijkstra", "shortest path", "topological sort", "dag", "kahn"],
    outcomes: [
      "Compute single-source shortest paths on non-negative weighted graphs using Dijkstra + Min-Heap.",
      "Explain why Dijkstra fails when negative edge weights exist.",
      "Order task dependencies in a Directed Acyclic Graph (DAG) via Topological Sort (Kahn's BFS / DFS).",
      "Detect cycles in directed graphs using in-degree counts or 3-color DFS.",
    ],
    checklist: [
      "I can trace Dijkstra's edge relaxation using a Priority Queue.",
      "I know why Topological Sort only exists for DAGs (Directed Acyclic Graphs).",
      "I can implement Kahn's algorithm using an in-degree array and a Queue.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.visualgoSssp,
      makeDoc("alg3-4-cp-dijk", "CP-Algorithms — Dijkstra's Algorithm", "CP-Algorithms", "https://cp-algorithms.com/graph/dijkstra.html", "Detailed proof, O(E log V) implementation, and edge relaxation logic."),
      makeDoc("alg3-4-cp-topo", "CP-Algorithms — Topological Sorting", "CP-Algorithms", "https://cp-algorithms.com/graph/topological-sort.html", "Explains dependency ordering and cycle detection cleanly."),
    ],
    exercises: [
      { title: "Simulate Dijkstra on VisuAlgo", description: "Watch priority queue relaxation step by step on weighted graphs.", level: "Hard", topic: "Shortest Paths", url: "https://visualgo.net/en/sssp" },
    ],
  },

  // --- Problem Solving Level 1 ---
  "ps1-1": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["understand problem", "constraints", "inputs", "outputs", "break down"],
    outcomes: [
      "Extract exact inputs, expected output format, and constraints before touching code.",
      "Use input constraints (e.g. N <= 10^5 vs N <= 100) to estimate allowed Big O complexity.",
      "Walk through 2–3 small manual examples to discover hidden rules.",
    ],
    checklist: [
      "I restate the problem in my own words before writing any code.",
      "I inspect constraints (like max array size) to rule out slow brute-force solutions early.",
      "I trace at least one tricky example by hand first.",
    ],
    mainAr: [DIRECT_RESOURCES.programmingAdvicesAlg1, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("ps1-1-fcc", "freeCodeCamp — How to Solve Coding Problems", "freeCodeCamp", "https://www.freecodecamp.org/news/how-to-solve-coding-problems/", "Actionable 4-step framework: understand, plan, divide, and refine.", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeRoadmap,
    ],
    exercises: [
      { title: "Problem Breakdown Drill", description: "Take 3 Easy problems and write inputs, outputs, and constraints before coding.", level: "Easy", topic: "Problem Analysis", url: "https://leetcode.com/problemset/" },
    ],
  },
  "ps1-2": {
    difficulty: "Beginner",
    studyTime: "35 min",
    keywords: ["pseudocode", "flowchart", "plan", "algorithm design"],
    outcomes: [
      "Write language-agnostic pseudocode outlining steps, loops, and conditions cleanly.",
      "Sketch decision flowcharts for multi-branch logic before translating to JavaScript.",
      "Catch logic flaws on paper where changes take seconds instead of debugging tangled code.",
    ],
    checklist: [
      "I separate thinking about the algorithm (pseudocode) from syntax.",
      "I can draw a clean flowchart for a multi-step decision process.",
      "I translate pseudocode blocks cleanly into well-named functions.",
    ],
    mainAr: [DIRECT_RESOURCES.programmingAdvicesAlg1],
    mainEn: [
      DIRECT_RESOURCES.diagramsNet,
      makeDoc("ps1-2-programiz", "Programiz — Flowchart in Programming", "Programiz", "https://www.programiz.com/article/flowchart-programming", "Standard flowchart symbols and practical programming examples.", "Articles & Tutorials"),
    ],
    exercises: [
      { title: "Design a Flowchart First", description: "Draw a flowchart in diagrams.net for prime checking or ATM logic.", level: "Easy", topic: "Pseudocode & Flowcharts", url: "https://app.diagrams.net/" },
    ],
  },
  "ps1-3": {
    difficulty: "Beginner",
    studyTime: "30 min",
    keywords: ["edge cases", "testing", "boundaries", "empty input", "negative"],
    outcomes: [
      "Systematically test boundary inputs: empty arrays, length 1, duplicates, negatives, zeros.",
      "Dry-run your code line by line with a trace table before clicking Submit.",
      "Write quick console assertions to verify assumptions locally.",
    ],
    checklist: [
      "I always check empty/single-element inputs before finalizing a function.",
      "I test minimum and maximum constraint boundaries.",
      "I trace variable values manually when an unexpected output occurs.",
    ],
    mainAr: [DIRECT_RESOURCES.programmingAdvicesAlg1, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("ps1-3-fcc", "freeCodeCamp — How to Test Your Code & Edge Cases", "freeCodeCamp", "https://www.freecodecamp.org/news/how-to-test-code/", "Practical guide to boundary values, assertions, and defensive testing.", "Articles & Tutorials"),
      DIRECT_RESOURCES.jsTutor,
    ],
    exercises: [
      { title: "Edge-Case Hunt", description: "Write 5 edge-case test inputs for a palindrome and max-element function.", level: "Easy", topic: "Edge Cases", url: "https://exercism.org/tracks/javascript" },
    ],
  },

  // --- Problem Solving Level 2 ---
  "ps2-1": {
    difficulty: "Beginner",
    studyTime: "45 min",
    keywords: ["math", "prime", "factorial", "digits", "gcd", "modulo"],
    outcomes: [
      "Extract and manipulate digits using `% 10` and `Math.floor(n / 10)`.",
      "Check prime numbers efficiently up to `Math.sqrt(n)` instead of `n`.",
      "Compute GCD (Euclidean algorithm) and divisibility patterns cleanly.",
    ],
    checklist: [
      "I can reverse an integer or sum its digits without converting to string.",
      "I know why prime checking only needs divisors up to √n.",
      "I can handle negative numbers and zero safely in math functions.",
    ],
    mainAr: [DIRECT_RESOURCES.programmingAdvicesAlg1, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("ps2-1-hr", "HackerRank — Algorithms Warmup", "HackerRank", "https://www.hackerrank.com/domains/algorithms", "Great starting ladder for math, divisibility, and number logic.", "Practice & Coding Challenges"),
      DIRECT_RESOURCES.exercismJs,
    ],
    exercises: [
      { title: "Warmup Math Problems", description: "Solve prime, digit-sum, and divisibility challenges on HackerRank.", level: "Easy", topic: "Math Problems", url: "https://www.hackerrank.com/domains/algorithms" },
    ],
  },
  "ps2-2": {
    difficulty: "Beginner",
    studyTime: "50 min",
    keywords: ["array problems", "string problems", "reverse", "rotate", "search"],
    outcomes: [
      "Apply single-pass scanning to track min, max, second-largest, and running totals.",
      "Transform strings and arrays without unnecessary O(n²) nested loops.",
      "Identify whether sorting, hashing, or two pointers gives the cleanest solution.",
    ],
    checklist: [
      "I can find max, min, and second largest in a single O(n) pass.",
      "I can rotate or reverse an array cleanly.",
      "I check string immutability and case normalization on text problems.",
    ],
    mainAr: [DIRECT_RESOURCES.elzeroPsPlaylist, DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.visualgoArray,
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Maximum Subarray", description: "Practice Kadane's O(n) single-pass algorithm.", level: "Medium", topic: "Array Problems", url: "https://leetcode.com/problems/maximum-subarray/" },
      { title: "Valid Anagram", description: "Compare string counts cleanly.", level: "Easy", topic: "String Problems", url: "https://leetcode.com/problems/valid-anagram/" },
    ],
  },
  "ps2-3": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["frequency counter", "duplicates", "hash map", "counting"],
    outcomes: [
      "Replace nested O(n²) comparison loops with an O(n) Frequency Map pattern.",
      "Use Set for instant duplicate detection and Map for counting occurrences.",
      "Find most-frequent elements, unique items, and anagrams in linear time.",
    ],
    checklist: [
      "I can build a frequency counter using `map.set(k, (map.get(k) || 0) + 1)`.",
      "I know when a fixed 26-letter array can replace a Map for lowercase strings.",
      "I can detect duplicates in O(n) using a Set.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel, DIRECT_RESOURCES.elzeroPsPlaylist],
    mainEn: [
      makeDoc("ps2-3-gfg", "GeeksforGeeks — Frequency Counting Technique", "GeeksforGeeks", "https://www.geeksforgeeks.org/frequency-counting/", "Explains frequency maps and fixed-alphabet counting arrays.", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Contains Duplicate", description: "Detect duplicates in O(n) using a Set.", level: "Easy", topic: "Frequency Counter", url: "https://leetcode.com/problems/contains-duplicate/" },
      { title: "Valid Anagram", description: "Verify equal character frequencies across two strings.", level: "Easy", topic: "Frequency Counter", url: "https://leetcode.com/problems/valid-anagram/" },
    ],
  },

  // --- Problem Solving Level 3 ---
  "ps3-1": {
    difficulty: "Intermediate",
    studyTime: "45 min",
    keywords: ["two sum", "hash map", "complement", "lookup"],
    outcomes: [
      "Invert pair-search problems into complement lookup (`target - current`).",
      "Store previously seen indices in a Map to achieve O(n) time in a single pass.",
      "Avoid reusing the exact same element index twice.",
    ],
    checklist: [
      "I can solve Two Sum in O(n) from memory and explain why it beats O(n²).",
      "I check the Map before inserting the current element so indices never collide.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      makeDoc("ps3-1-neet", "NeetCode — Two Sum Explained & Solution", "NeetCode", "https://neetcode.io/solutions/two-sum", "Visual breakdown comparing brute force, sorting, and O(n) Hash Map.", "Articles & Tutorials"),
      DIRECT_RESOURCES.neetcodeBlind75,
    ],
    exercises: [
      { title: "Two Sum (LeetCode #1)", description: "Solve the classic Hash Map lookup problem.", level: "Easy", topic: "Hash Map", url: "https://leetcode.com/problems/two-sum/" },
    ],
  },
  "ps3-2": {
    difficulty: "Intermediate",
    studyTime: "50 min",
    keywords: ["stack", "queue", "valid parentheses", "monotonic stack"],
    outcomes: [
      "Recognize bracket matching, expression parsing, and 'next greater element' as Stack problems.",
      "Use a Queue for stream buffering and BFS state transitions.",
      "Verify stack emptiness at the end so unclosed openers don't slip through.",
    ],
    checklist: [
      "I check `!stack.length` before popping and verify `stack.length === 0` at return.",
      "I understand how a monotonic stack maintains increasing/decreasing order.",
    ],
    mainAr: [DIRECT_RESOURCES.adelNasimDsPlaylist, DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.visualgoList,
      DIRECT_RESOURCES.neetcodeRoadmap,
    ],
    exercises: [
      { title: "Valid Parentheses (LeetCode #20)", description: "Match nested brackets in O(n) using a Stack.", level: "Easy", topic: "Stacks", url: "https://leetcode.com/problems/valid-parentheses/" },
    ],
  },
  "ps3-3": {
    difficulty: "Advanced",
    studyTime: "65 min",
    keywords: ["trees", "graphs", "bfs", "dfs", "connected components", "islands"],
    outcomes: [
      "Translate grid/matrix problems into implicit graph BFS/DFS traversals.",
      "Choose DFS for recursive subtree aggregation and BFS for shortest steps/level order.",
      "Track visited nodes reliably to prevent infinite cycles in graphs.",
    ],
    checklist: [
      "I can solve tree depth and tree inversion cleanly with recursion.",
      "I can write BFS and DFS on both adjacency lists and 2D grids.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.neetcodeTrees,
      DIRECT_RESOURCES.neetcodeGraphs,
      DIRECT_RESOURCES.visualgoBfsDfs,
    ],
    exercises: [
      { title: "Invert Binary Tree", description: "Warm up recursive tree traversal.", level: "Easy", topic: "Trees", url: "https://leetcode.com/problems/invert-binary-tree/" },
      { title: "NeetCode Trees & Graphs Path", description: "Tackle core graph traversal and tree interview problems.", level: "Medium", topic: "Trees & Graphs", url: "https://neetcode.io/roadmap" },
    ],
  },
  "ps3-4": {
    difficulty: "Advanced",
    studyTime: "75 min",
    keywords: ["dynamic programming", "climbing stairs", "coin change", "memoization", "tabulation"],
    outcomes: [
      "Break word problems into state variables, base cases, and transition choices.",
      "Start with a clear recursive tree + memoization before converting to bottom-up tables.",
      "Practice core DP families: 1D Fibonacci-style, Knapsack/Coin Change, and Grid paths.",
    ],
    checklist: [
      "I can derive the recurrence relation for Climbing Stairs and Coin Change.",
      "I always test small base cases (0, 1) before filling the DP table.",
    ],
    mainAr: [DIRECT_RESOURCES.mostafaSaadChannel],
    mainEn: [
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      DIRECT_RESOURCES.recursionViz,
      DIRECT_RESOURCES.neetcodeRoadmap,
    ],
    exercises: [
      { title: "Climbing Stairs", description: "Master 1D DP state transitions.", level: "Easy", topic: "Dynamic Programming", url: "https://leetcode.com/problems/climbing-stairs/" },
      { title: "Coin Change", description: "Solve minimum-coins unbounded knapsack DP.", level: "Medium", topic: "Dynamic Programming", url: "https://leetcode.com/problems/coin-change/" },
    ],
  },
};

// ============================================
// 3. CURRICULUM DATA (IDs 100% PRESERVED)
// ============================================

function lesson(id: string, title: string, description: string): LessonItem {
  const spec = LESSON_SPECS[id] || {};
  return {
    id,
    title,
    description,
    difficulty: spec.difficulty || "Intermediate",
    studyTime: spec.studyTime || "40 min",
    keywords: spec.keywords || [],
    learningOutcomes: spec.outcomes || [],
    completionChecklist: spec.checklist || [],
    mainResources: {
      ar: spec.mainAr || [],
      en: spec.mainEn || [],
    },
    exercises: spec.exercises || [],
  };
}

export const SUBJECTS: SubjectItem[] = [
  {
    id: "js",
    name: "JavaScript",
    shortName: "JS",
    icon: "JS",
    accentColor: "#eab308",
    description: "Master JavaScript from fundamentals and core data handling to async execution and internals.",
    levels: [
      {
        id: "js1",
        name: "Level 1 — Fundamentals",
        description: "Build a rock-solid foundation in variables, types, logic, loops, and functions.",
        roadmapNote: {
          title: "Ready for Parallel Practice & TypeScript Basics",
          required: ["js1-1", "js1-2", "js1-3", "js1-4", "js1-5", "js1-6"],
          text: "بعد ما تخلصي JavaScript Level 1 (Fundamentals)، تقدري تبدأي Problem Solving Level 1 & 2 (Thinking & Beginner Practice) بالتوازي مع تكملة Core JavaScript (Level 2). وكمان ممكن تفتحي مقدمة TypeScript (Level 1) لو حابة.",
          links: [
            { label: "Open Problem Solving Track", subjectId: "ps" },
            { label: "Peek at TypeScript Level 1", subjectId: "ts" },
          ],
        },
        lessons: [
          lesson("js1-1", "Variables: let, const and var", "Understand variable declarations, reassignment, block scope, and the Temporal Dead Zone."),
          lesson("js1-2", "Data Types & Type Conversion", "Primitive types, typeof, explicit vs implicit coercion, truthy and falsy values."),
          lesson("js1-3", "Operators", "Arithmetic, strict comparison, logical short-circuiting, nullish coalescing (??) and optional chaining (?.)."),
          lesson("js1-4", "Conditions", "if, else, else if, switch, guard clauses, and ternary expressions."),
          lesson("js1-5", "Loops", "for, while, do...while, for...of, break, and continue."),
          lesson("js1-6", "Functions", "Declarations, expressions, arrow functions, default parameters, and return values."),
        ],
      },
      {
        id: "js2",
        name: "Level 2 — Core JavaScript",
        description: "Essential data handling skills for real projects, TypeScript, and DSA.",
        roadmapNote: {
          title: "Milestone Note: Ready to Start Data Structures & TypeScript!",
          required: ["js1-1", "js1-2", "js1-3", "js1-4", "js1-5", "js1-6", "js2-1", "js2-2", "js2-3", "js2-4", "js2-5", "js2-6"],
          text: "مش لازم تخلصي Advanced JavaScript بالكامل علشان تبدأي Data Structures! بمجرد ما تخلصي Level 2 (Core JavaScript — Arrays, Objects, Methods, Map/Set)، تقدري تبدأي Data Structures (Level 1 & 2) وكمان TypeScript Fundamentals بالتوازي مع تكملة Intermediate JavaScript (Level 3).",
          links: [
            { label: "Start Data Structures →", subjectId: "ds" },
            { label: "Start TypeScript →", subjectId: "ts" },
          ],
        },
        lessons: [
          lesson("js2-1", "Arrays", "Array creation, indexing, mutation vs non-mutating operations, and iteration."),
          lesson("js2-2", "Objects", "Properties, methods, object references, Object.keys/values/entries, and nested objects."),
          lesson("js2-3", "Strings & String Methods", "String immutability, indexing, searching, slicing, template literals, and transformation."),
          lesson("js2-4", "Array Methods", "map, filter, reduce, find, some, every, forEach, and numeric sorting."),
          lesson("js2-5", "Destructuring, Spread & Rest", "Modern ES6 unpacking and immutable cloning patterns for arrays, objects, and parameters."),
          lesson("js2-6", "Set, Map & References", "Unique collections, key-value Maps, shallow copies vs deep copies (structuredClone)."),
        ],
      },
      {
        id: "js3",
        name: "Level 3 — Intermediate JavaScript",
        description: "Understand how JavaScript executes behind the scenes and master asynchronous flows.",
        roadmapNote: {
          title: "Milestone Note: Ready to Start Node.js & Backend!",
          required: ["js2-1", "js2-2", "js2-4", "js3-5", "js3-6", "js3-7"],
          text: "بعد ما تخلصي Level 3 (بالذات Modules, Promises, Async/Await, و Event Loop)، انتي جاهزة تماماً تبدأي Node.js وبناء الـ Backend APIs بالتوازي مع تكملة Level 4 (Advanced JS) ومسار الـ Algorithms.",
          links: [
            { label: "Continue to Algorithms →", subjectId: "alg" },
            { label: "Practice Problem Solving →", subjectId: "ps" },
          ],
        },
        lessons: [
          lesson("js3-1", "Execution Context & Call Stack", "How JavaScript creates contexts and manages nested function calls."),
          lesson("js3-2", "Scope, Hoisting & Closures", "Lexical scope chains, block scope, TDZ, and practical closures."),
          lesson("js3-3", "this, call, apply & bind", "Dynamic vs lexical `this` across methods, callbacks, and explicit binding."),
          lesson("js3-4", "Prototypes & Classes", "The prototype chain, constructors, inheritance, and modern ES6 classes."),
          lesson("js3-5", "Modules", "Organizing clean codebases with ES Modules import and export."),
          lesson("js3-6", "Callbacks, Promises & Async/Await", "Asynchronous JavaScript patterns, concurrency, and error handling."),
          lesson("js3-7", "Event Loop", "Call stack, Web/Node APIs, macrotasks, microtasks, and non-blocking execution."),
        ],
      },
      {
        id: "js4",
        name: "Level 4 — Advanced JavaScript",
        description: "Deep language internals, metaprogramming, and memory optimization.",
        lessons: [
          lesson("js4-1", "Higher-Order Functions", "First-class functions, callbacks, composition, currying, and memoization."),
          lesson("js4-2", "Iterators & Generators", "Iteration protocols, Symbol.iterator, yield, and lazy sequences."),
          lesson("js4-3", "WeakMap, WeakSet & Symbol", "Weak references, garbage collection safety, and unique property keys."),
          lesson("js4-4", "Proxy, Reflect & Property Descriptors", "Intercept object operations and control property behavior."),
          lesson("js4-5", "Memory Management & Performance", "Mark-and-sweep garbage collection, spotting memory leaks, and profiling."),
        ],
      },
    ],
  },
  {
    id: "ts",
    name: "TypeScript",
    shortName: "TS",
    icon: "TS",
    accentColor: "#3b82f6",
    description: "Add static type safety, clean interfaces, generics, and strict tooling to JavaScript.",
    levels: [
      {
        id: "ts1",
        name: "Level 1 — Fundamentals & Basic Types",
        description: "Start with TypeScript compiler setup, annotations, inference, and union types.",
        roadmapNote: {
          title: "Parallel Study Tip: TypeScript + Core JS",
          required: ["ts1-1", "ts1-2", "ts1-3", "ts1-4", "ts1-5"],
          text: "ممتاز! بمجرد ما تخلصي TypeScript Level 1 تقدري تطبقي الـ Types على مشاريع الـ JavaScript الصغيرة فوراً، وتكملي Level 2 (Interfaces & Generics) بالتوازي مع Intermediate JS أو Node.js.",
          links: [
            { label: "Review JS Level 3 →", subjectId: "js" },
          ],
        },
        lessons: [
          lesson("ts1-1", "Introduction & Setup", "TypeScript compiler (tsc), tsconfig basics, and TypeScript Playground."),
          lesson("ts1-2", "Basic Types", "string, number, boolean, arrays, any, unknown, void, and never."),
          lesson("ts1-3", "Type Inference & Annotations", "When TypeScript infers types automatically vs explicit annotations."),
          lesson("ts1-4", "Functions & Function Types", "Typed parameters, return types, optional parameters, and callback signatures."),
          lesson("ts1-5", "Union, Literal & Type Aliases", "Combine flexible types safely with unions, literals, and aliases."),
        ],
      },
      {
        id: "ts2",
        name: "Level 2 — Objects, Interfaces & OOP",
        description: "Model real application contracts with interfaces, classes, generics, and narrowing.",
        lessons: [
          lesson("ts2-1", "Objects & Interfaces", "Define object contracts, optional/readonly fields, and interface inheritance."),
          lesson("ts2-2", "Classes & Access Modifiers", "Constructors, public, private, protected, readonly, and implements."),
          lesson("ts2-3", "Generics", "Reusable functions, generic wrappers, keyof, and generic constraints."),
          lesson("ts2-4", "Enums, Tuples & Type Narrowing", "Tuples, enums vs as const, type guards, and discriminated unions."),
        ],
      },
      {
        id: "ts3",
        name: "Level 3 — Advanced Types",
        description: "Master built-in utility types, conditional/mapped types, and declaration modules.",
        lessons: [
          lesson("ts3-1", "Utility Types", "Partial, Required, Pick, Omit, Record, ReturnType, and Awaited."),
          lesson("ts3-2", "Conditional & Mapped Types", "Derive dynamic types from existing shapes with extends and infer."),
          lesson("ts3-3", "Modules & Namespaces", "Type-only imports, .d.ts declarations, and modern module organization."),
        ],
      },
      {
        id: "ts4",
        name: "Level 4 — Tooling & Advanced Concepts",
        description: "Prepare for strict production TypeScript configurations and frameworks.",
        lessons: [
          lesson("ts4-1", "Decorators", "Understand standard vs experimental decorators in modern frameworks."),
          lesson("ts4-2", "Compiler & tsconfig", "Strict mode flags, module resolution, and real project setup."),
        ],
      },
    ],
  },
  {
    id: "ds",
    name: "Data Structures",
    shortName: "Data Struct",
    icon: "DS",
    accentColor: "#10b981",
    description: "Learn how data is stored, organized, and accessed efficiently in memory.",
    levels: [
      {
        id: "ds1",
        name: "Level 1 — Foundations",
        description: "Understand Big O complexity analysis and foundational linear structures.",
        lessons: [
          lesson("ds1-1", "Time & Space Complexity — Big O", "Analyze how runtime and memory scale with input size N."),
          lesson("ds1-2", "Arrays", "Contiguous memory, O(1) indexing, shifting costs, and array operations."),
          lesson("ds1-3", "Strings", "String immutability, character encoding, and common manipulation patterns."),
        ],
      },
      {
        id: "ds2",
        name: "Level 2 — Essential Structures",
        description: "Core structures used daily in coding interviews and system logic.",
        roadmapNote: {
          title: "Milestone Note: Ready for Searching, Sorting & Patterns!",
          required: ["ds1-1", "ds1-2", "ds1-3", "ds2-1", "ds2-2", "ds2-3", "ds2-4"],
          text: "بمجرد ما تخلصي Level 1 & 2 في Data Structures (Arrays, Linked Lists, Stacks, Queues, Hash Tables)، تقدري تبدأي Algorithms Level 1 & 2 (Searching, Sorting, Two Pointers, Sliding Window) بالتوازي مع تكملة Trees & Graphs هنا!",
          links: [
            { label: "Start Algorithms →", subjectId: "alg" },
            { label: "Practice DS Problems →", subjectId: "ps" },
          ],
        },
        lessons: [
          lesson("ds2-1", "Linked Lists", "Singly and doubly linked lists, pointer updates, and reversal."),
          lesson("ds2-2", "Stacks", "LIFO discipline, O(1) push/pop, and bracket/undo applications."),
          lesson("ds2-3", "Queues", "FIFO discipline, circular buffers, and why Array.shift is slow."),
          lesson("ds2-4", "Hash Tables", "Hash functions, collision handling, and O(1) key-value lookup."),
        ],
      },
      {
        id: "ds3",
        name: "Level 3 — Non-Linear Structures",
        description: "Recursion, hierarchical Trees, Binary Search Trees, and Heaps.",
        lessons: [
          lesson("ds3-1", "Recursion", "Base cases, recursive steps, call stack frames, and recursion trees."),
          lesson("ds3-2", "Trees & Binary Trees", "Nodes, height, Preorder/Inorder/Postorder DFS, and Level-order BFS."),
          lesson("ds3-3", "Binary Search Trees", "BST ordering invariant, search, insert, delete, and balance."),
          lesson("ds3-4", "Heaps & Priority Queues", "Min/Max heaps, array index math, and heapify operations."),
        ],
      },
      {
        id: "ds4",
        name: "Level 4 — Advanced Structures",
        description: "Structures powering graph algorithms, autocomplete, and connectivity.",
        lessons: [
          lesson("ds4-1", "Graphs", "Vertices, edges, directed/weighted graphs, adjacency lists vs matrices."),
          lesson("ds4-2", "Tries", "Prefix trees for fast O(L) dictionary search and autocomplete."),
          lesson("ds4-3", "Disjoint Set Union", "Union-Find with path compression and union by rank."),
        ],
      },
    ],
  },
  {
    id: "alg",
    name: "Algorithms",
    shortName: "Algorithms",
    icon: "AL",
    accentColor: "#8b5cf6",
    description: "Master searching, sorting, reusable problem-solving patterns, and graph/DP strategies.",
    levels: [
      {
        id: "alg1",
        name: "Level 1 — Basic Algorithms",
        description: "Start with searching algorithms and foundational sorting strategies.",
        lessons: [
          lesson("alg1-1", "Linear Search", "Sequential scanning and when O(n) search is appropriate."),
          lesson("alg1-2", "Binary Search", "Halving sorted or monotonic search spaces in O(log n)."),
          lesson("alg1-3", "Bubble, Selection & Insertion Sort", "Quadratic in-place sorting mechanics and stability."),
          lesson("alg1-4", "Merge Sort & Quick Sort", "Divide-and-conquer O(n log n) sorting algorithms."),
        ],
      },
      {
        id: "alg2",
        name: "Level 2 — Problem-Solving Patterns",
        description: "Reusable patterns that turn brute-force O(n²) loops into O(n) solutions.",
        roadmapNote: {
          title: "Bridge Note: Connect Patterns to Daily Problem Solving",
          required: ["alg2-1", "alg2-2", "alg2-3"],
          text: "الـ Patterns دي (Two Pointers, Sliding Window, Prefix Sum) هي العمود الفقري لمعظم مسائل المقابلات. قبل ما تدخلي على Level 3 (BFS & DFS)، تأكدي إنك فاهمة Graphs و Queues و Recursion من قسم Data Structures.",
          links: [
            { label: "Review Graphs & Recursion (DS) →", subjectId: "ds" },
            { label: "Apply in Problem Solving →", subjectId: "ps" },
          ],
        },
        lessons: [
          lesson("alg2-1", "Two Pointers", "Converging and slow/fast index techniques for arrays and strings."),
          lesson("alg2-2", "Sliding Window", "Fixed and variable windows for contiguous subarrays and substrings."),
          lesson("alg2-3", "Prefix Sum", "Precomputing cumulative sums for O(1) range queries."),
          lesson("alg2-4", "Recursion & Backtracking", "Exploring decision trees with choose, explore, and unchoose."),
        ],
      },
      {
        id: "alg3",
        name: "Level 3 — Advanced Algorithms",
        description: "Graph traversal, greedy choice analysis, dynamic programming, and shortest paths.",
        lessons: [
          lesson("alg3-1", "BFS & DFS", "Level-order Queue traversal vs depth-first Stack/Recursion traversal."),
          lesson("alg3-2", "Greedy Algorithms", "Local optimal choices and spotting when greedy fails."),
          lesson("alg3-3", "Dynamic Programming", "Overlapping subproblems, memoization, and bottom-up tabulation."),
          lesson("alg3-4", "Shortest Paths & Topological Sort", "Dijkstra's algorithm and DAG dependency ordering."),
        ],
      },
    ],
  },
  {
    id: "ps",
    name: "Problem Solving",
    shortName: "Problem Solving",
    icon: "PS",
    accentColor: "#f97316",
    description: "Practice breaking down problems, testing edge cases, and applying DSA patterns step by step.",
    levels: [
      {
        id: "ps1",
        name: "Level 1 — Thinking Foundations",
        description: "Learn a structured workflow before writing a single line of code.",
        lessons: [
          lesson("ps1-1", "Understand the Problem", "Analyze inputs, outputs, constraints, and target complexity."),
          lesson("ps1-2", "Pseudocode & Flowcharts", "Plan clean step-by-step logic on paper before coding."),
          lesson("ps1-3", "Edge Cases & Testing", "Catch empty inputs, single items, duplicates, and boundary bugs."),
        ],
      },
      {
        id: "ps2",
        name: "Level 2 — Beginner Practice",
        description: "Build fluency and confidence with foundational coding exercises.",
        lessons: [
          lesson("ps2-1", "Number & Math Problems", "Digits, primes up to √n, divisibility, and Euclidean GCD."),
          lesson("ps2-2", "Array & String Problems", "Single-pass scanning, reversals, rotations, and text transforms."),
          lesson("ps2-3", "Frequency Counting & Duplicates", "Using Map and Set to solve occurrence problems in O(n)."),
        ],
      },
      {
        id: "ps3",
        name: "Level 3 — Patterns & Interview Problems",
        description: "Combine Data Structures and Algorithms on real interview problems.",
        lessons: [
          lesson("ps3-1", "Two Sum & Hash Map Problems", "Optimize pair and lookup problems to linear time."),
          lesson("ps3-2", "Stack & Queue Problems", "Balanced parentheses, monotonic stacks, and queue tasks."),
          lesson("ps3-3", "Trees & Graph Problems", "Grid BFS/DFS, tree recursion, and connected components."),
          lesson("ps3-4", "Dynamic Programming Problems", "Climbing stairs, coin change, and 1D/2D DP patterns."),
        ],
      },
    ],
  },
];

// ============================================
// 4. ROADMAP MILESTONES (5-STAGE BILINGUAL ROADMAP)
// ============================================

export const MILESTONES: MilestoneItem[] = [
  {
    id: "stage-1-foundations",
    stage: "Stage 1 — Programming Foundations",
    title: "أساسيات البرمجة بـ JavaScript Fundamentals",
    target: "js",
    required: ["js1-1", "js1-2", "js1-3", "js1-4", "js1-5", "js1-6"],
    recommended: ["ps1-1", "ps1-2"],
    description:
      "دي نقطة البداية الأساسية. اتعلمي هنا Variables, Data Types, Operators, Conditions, Loops و Functions كويس جداً، ومعاها تمارين بسيطة من Problem Solving Level 1.",
    prerequisites: [
      "لا توجد متطلبات سابقة — ابدأي هنا مباشرة من الصفر.",
      "JavaScript Level 1 (js1-1 to js1-6).",
    ],
    skills: [
      "كتابة Functions نظيفة وفهم الفرق بين let و const و var.",
      "التحكم في مسار الكود بالـ Conditions والـ Loops بدون أخطاء حدود.",
    ],
    next: "بعد المرحلة دي تقدري تبدأي Level 2 (Core JavaScript)، وكمان تبدأي TypeScript Level 1 و Problem Solving Level 2 بالتوازي.",
    parallel: [
      "Problem Solving Level 1 & 2 (Understanding, Pseudocode, Math Problems).",
      "تطبيقات صغيرة بالـ Loops والـ Functions بدل مجرد القراءة.",
    ],
  },
  {
    id: "start-dsa",
    stage: "Stage 2A — Core JS & Readiness for DSA",
    title: "Core JavaScript & TypeScript · جاهزة تبدأي Data Structures",
    target: "js",
    required: ["js2-1", "js2-2", "js2-3", "js2-4", "js2-5", "js2-6"],
    recommended: ["ts1-1", "ts1-2", "ts1-3", "ts1-4", "ts1-5"],
    description:
      "مش لازم تخلصي Advanced JavaScript بالكامل علشان تبدأي Data Structures! بمجرد ما تبقي مرتاحة في Arrays, Objects, Strings, Array Methods, Map و Set، تقدري تبدأي Data Structures و TypeScript بالتوازي مع Intermediate JavaScript.",
    prerequisites: [
      "JavaScript Level 1 (Fundamentals: Variables, Conditions, Loops, Functions).",
      "القدرة على استخدام Arrays, Objects, Loops و Array Methods (map/filter/reduce).",
    ],
    skills: [
      "التعامل مع Arrays و Objects و Strings و Map/Set بثقة.",
      "فهم References والفرق بين Shallow Copy و Deep Copy.",
    ],
    next: "ابدأي Data Structures Level 1 (Big O, Arrays, Strings) وكملي TypeScript Level 1 & 2 بالتوازي.",
    parallel: [
      "TypeScript Fundamentals (ts1) بالتوازي مع JavaScript Level 3.",
      "Problem Solving Level 2 (Arrays, Strings, Frequency Counting).",
    ],
  },
  {
    id: "start-node",
    stage: "Stage 2B — Asynchronous JS & Backend Readiness",
    title: "Ready to Start Node.js · جاهزة تبدأي Backend",
    target: "js",
    required: ["js3-5", "js3-6", "js3-7"],
    recommended: ["js3-1", "js3-2", "js3-3", "js3-4"],
    description:
      "تقدري تبدأي Node.js بعد ما تخلصي JavaScript Fundamentals و Core Concepts، وتكوني فاهمة كويس التعامل مع Modules و Promises / Async-Await و الـ Event Loop.",
    prerequisites: [
      "JavaScript Level 1 & Level 2 بالكامل.",
      "ES Modules (js3-5), Callbacks/Promises/Async-Await (js3-6), و Event Loop (js3-7).",
    ],
    skills: [
      "تقسيم الكود باستخدام import/export.",
      "التعامل مع Async APIs و Error Handling باستخدام try/catch.",
      "فهم الفرق بين Call Stack و Microtasks و Macrotasks.",
    ],
    next: "ابدأي Node.js (npm, File System, HTTP, Express & REST APIs) وطبقي معها TypeScript.",
    parallel: [
      "كملي JavaScript Level 4 (Advanced JS) وقت ما تحتاجيه في مشاريعك.",
      "استمري في Data Structures & Problem Solving بشكل أسبوعي منتظم.",
    ],
  },
  {
    id: "node-ds",
    stage: "Stage 3 — Data Structures",
    title: "Data Structures Roadmap (Linear -> Trees -> Graphs)",
    target: "ds",
    required: ["ds1-1", "ds1-2", "ds1-3", "ds2-1", "ds2-2", "ds2-3", "ds2-4"],
    recommended: ["ds3-1", "ds3-2", "ds3-3"],
    description:
      "ابدأي بـ Big O و Arrays و Linked Lists و Stacks و Queues و Hash Tables. وقبل ما تدخلي على Trees و Binary Search Trees، اتأكدي إنك فاهمة Recursion و أساسيات Linked Lists كويس.",
    prerequisites: [
      "JavaScript Core (Arrays, Objects, Functions, Map/Set).",
      "DS Level 1 & Level 2 (Big O, Arrays, Strings, Linked Lists, Stacks, Queues, Hash Tables).",
    ],
    skills: [
      "تحليل Time & Space Complexity لأي كود بتكتبيه.",
      "اختيار الهيكل الأنسب للمشكلة (Array vs LinkedList vs Stack vs Queue vs HashMap).",
    ],
    next: "بعد DS Level 2 تقدري تبدأي Algorithms Level 1 & 2 فوراً، وتكملي Trees & Heaps & Graphs بالتدريج.",
    parallel: [
      "تطبيق كل Data Structure بالكود في JavaScript أو TypeScript.",
      "حل مسائل Two Sum, Valid Parentheses, و Valid Anagram في قسم Problem Solving.",
    ],
  },
  {
    id: "node-alg",
    stage: "Stage 4 — Algorithms & Patterns",
    title: "Algorithms Roadmap (Search/Sort -> Patterns -> Graph/DP)",
    target: "alg",
    required: ["alg1-1", "alg1-2", "alg1-3", "alg1-4", "alg2-1", "alg2-2", "alg2-3"],
    recommended: ["ds3-1", "ds4-1"],
    description:
      "هنا بتتعلمي إزاي تسرّعي البحث والترتيب وتحوّلي الـ Brute Force O(n²) لحلول O(n) باستخدام Two Pointers و Sliding Window و Prefix Sum. وقبل دراسة BFS و DFS بعمق، اتأكدي إنك فاهمة تمثيل الـ Graphs و Queues و Stacks.",
    prerequisites: [
      "DS Level 1 & Level 2 (Arrays, Hash Tables, Stacks, Queues).",
      "قبل Level 3 (BFS/DFS/Shortest Paths): لازم Recursion (ds3-1) و Graphs (ds4-1).",
    ],
    skills: [
      "استخدام Binary Search على أي مساحة بحث مرتبة.",
      "تطبيق Two Pointers و Sliding Window و Prefix Sum على مسائل المصفوفات والنصوص.",
    ],
    next: "ادخلي على Backtracking, BFS/DFS, Greedy, و Dynamic Programming مع التدريب العملي المستمر.",
    parallel: [
      "Problem Solving Level 3 (Interview Patterns).",
      "مشاريع Node.js / TypeScript العملية علشان التوازن بين الـ Engineering والـ Problem Solving.",
    ],
  },
  {
    id: "stage-5-ps",
    stage: "Stage 5 — Continuous Problem Solving",
    title: "Problem Solving · مسار التدريب المستمر",
    target: "ps",
    required: ["ps1-1", "ps1-2", "ps1-3", "ps2-1", "ps2-2", "ps2-3"],
    recommended: ["ps3-1", "ps3-2", "ps3-3", "ps3-4"],
    description:
      "الـ Problem Solving مش مادة منفصلة تستني تخلصي الباقي علشان تبدأيها — دي مهارة بتتذاكر بالتوازي من أول يوم مع JavaScript و Data Structures و Algorithms.",
    prerequisites: [
      "للمستوى 1 و 2: JavaScript Level 1 & 2 فقط.",
      "للمستوى 3: أساسيات Data Structures (Hash Tables, Stacks, Trees, Graphs) و Algorithms.",
    ],
    skills: [
      "تحليل المسألة وكتابة Pseudocode واكتشاف الـ Edge Cases قبل كتابة الكود.",
      "ربط المسألة بالـ Pattern المناسب (Hash Map, Two Pointers, Sliding Window, BFS/DFS, DP).",
    ],
    next: "كملي حل مسائل متنوعة من NeetCode Roadmap وشيتات د. مصطفى سعد بشكل منتظم (3–5 مسائل أسبوعياً).",
    parallel: [
      "يتذاكر بالتوازي مع كل المستويات من JavaScript Level 1 لحد Algorithms Level 3.",
    ],
  },
];

// ============================================
// 5. ADDITIONAL RESOURCES LIBRARY GENERATOR
// Direct, categorized, separated Arabic & English
// ============================================

export const OTHER_CATEGORY_ORDER: ResourceCategory[] = [
  "Videos & Courses",
  "Articles & Tutorials",
  "Official Documentation",
  "Books & Learning Guides",
  "Interactive Learning",
  "Visual Explanations & Simulations",
  "Practice & Coding Challenges",
  "GitHub Repositories & Examples",
];

export function getSubjectOfLesson(lessonId: string): SubjectItem | undefined {
  return SUBJECTS.find((s) => s.levels.some((l) => l.lessons.some((les) => les.id === lessonId)));
}

export function getOtherResourceSuggestions(item: LessonItem): ResourceItem[] {
  const subject = getSubjectOfLesson(item.id);
  const sid = subject?.id || "js";
  const mainIds = new Set([
    ...(item.mainResources?.ar || []).map((r) => r.id),
    ...(item.mainResources?.en || []).map((r) => r.id),
  ]);

  const pool: ResourceItem[] = [];

  if (sid === "js") {
    pool.push(
      // Arabic
      DIRECT_RESOURCES.elzeroJsPlaylist,
      DIRECT_RESOURCES.abdelrahmanJsPlaylist,
      DIRECT_RESOURCES.elzeroJsPlan,
      DIRECT_RESOURCES.hsoubJsWiki,
      DIRECT_RESOURCES.hsoubJsArticles,
      DIRECT_RESOURCES.elzeroJsTutorials,
      DIRECT_RESOURCES.elzeroPsPlaylist,
      // English
      DIRECT_RESOURCES.fccJsCourse,
      DIRECT_RESOURCES.netNinjaJsPlaylist,
      DIRECT_RESOURCES.eloquentJsBook,
      DIRECT_RESOURCES.jsInfoHome,
      makeDoc("lib-mdn-js", "MDN Web Docs — JavaScript Complete Reference", "MDN Web Docs", "https://developer.mozilla.org/en-US/docs/Web/JavaScript", "Authoritative Mozilla reference covering guides, syntax, and built-in objects."),
      DIRECT_RESOURCES.jsTutor,
      DIRECT_RESOURCES.jsv9000,
      DIRECT_RESOURCES.loupe,
      DIRECT_RESOURCES.exercismJs,
      DIRECT_RESOURCES.ghJsQuestions,
      DIRECT_RESOURCES.ghCleanCodeJs,
      DIRECT_RESOURCES.ghJsAlgorithms
    );
  } else if (sid === "ts") {
    pool.push(
      // Arabic
      DIRECT_RESOURCES.elzeroTsPlaylist,
      DIRECT_RESOURCES.elzeroTsPlan,
      DIRECT_RESOURCES.hsoubJsWiki,
      // English
      DIRECT_RESOURCES.moshTsVideo,
      DIRECT_RESOURCES.fccTsCourse,
      DIRECT_RESOURCES.traversyTsCourse,
      makeDoc("lib-ts-handbook", "TypeScript Official Handbook", "TypeScript Official", "https://www.typescriptlang.org/docs/handbook/intro.html", "Complete official handbook from everyday types to type manipulation."),
      makeDoc("lib-ts-tsconfig", "TypeScript TSConfig Reference", "TypeScript Official", "https://www.typescriptlang.org/tsconfig/", "Full documentation for every compiler flag."),
      DIRECT_RESOURCES.tsPlayground,
      DIRECT_RESOURCES.exercismTs,
      DIRECT_RESOURCES.ghCleanCodeJs
    );
  } else if (sid === "ds" || sid === "alg") {
    pool.push(
      // Arabic
      DIRECT_RESOURCES.adelNasimDsPlaylist,
      DIRECT_RESOURCES.programmingAdvicesAlg1,
      DIRECT_RESOURCES.programmingAdvicesAlg2,
      DIRECT_RESOURCES.mostafaSaadChannel,
      DIRECT_RESOURCES.mostafaSaadGithub,
      DIRECT_RESOURCES.elzeroPsPlaylist,
      // English
      DIRECT_RESOURCES.fccDsaJs,
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      DIRECT_RESOURCES.neetcodeBlind75,
      DIRECT_RESOURCES.neetcodeTrees,
      DIRECT_RESOURCES.neetcodeGraphs,
      makeDoc("lib-cp-alg", "CP-Algorithms — Detailed Algorithm Guides", "CP-Algorithms", "https://cp-algorithms.com/", "Deep, proof-backed guides for data structures, graphs, and math."),
      makeDoc("lib-gfg-dsa", "GeeksforGeeks — DSA Self-Paced Archive", "GeeksforGeeks", "https://www.geeksforgeeks.org/data-structures/", "Topic-by-topic articles and implementation comparisons.", "Articles & Tutorials"),
      makeDoc("lib-programiz-dsa", "Programiz — Beginner DSA Tutorials", "Programiz", "https://www.programiz.com/dsa", "Visual, step-by-step explanations of core structures and sorting.", "Articles & Tutorials"),
      DIRECT_RESOURCES.visualgoHome,
      DIRECT_RESOURCES.algorithmVisualizer,
      DIRECT_RESOURCES.usfcaVisualizations,
      DIRECT_RESOURCES.recursionViz,
      DIRECT_RESOURCES.neetcodeRoadmap,
      DIRECT_RESOURCES.ghJsAlgorithms
    );
  } else if (sid === "ps") {
    pool.push(
      // Arabic
      DIRECT_RESOURCES.programmingAdvicesAlg1,
      DIRECT_RESOURCES.programmingAdvicesAlg2,
      DIRECT_RESOURCES.elzeroPsPlaylist,
      DIRECT_RESOURCES.mostafaSaadChannel,
      DIRECT_RESOURCES.mostafaSaadGithub,
      // English
      DIRECT_RESOURCES.neetcodeBlind75,
      DIRECT_RESOURCES.abdulBariAlgPlaylist,
      makeDoc("lib-fcc-ps", "freeCodeCamp — How to Solve Coding Problems", "freeCodeCamp", "https://www.freecodecamp.org/news/how-to-solve-coding-problems/", "Structured framework for reading constraints and planning solutions.", "Articles & Tutorials"),
      DIRECT_RESOURCES.visualgoHome,
      DIRECT_RESOURCES.diagramsNet,
      DIRECT_RESOURCES.recursionViz,
      DIRECT_RESOURCES.neetcodeRoadmap,
      DIRECT_RESOURCES.exercismJs,
      makeDoc("lib-leetcode-set", "LeetCode Problem Set", "LeetCode", "https://leetcode.com/problemset/", "Filterable coding challenges by topic tag and difficulty.", "Practice & Coding Challenges"),
      makeDoc("lib-hackerrank-alg", "HackerRank — Algorithms Domain", "HackerRank", "https://www.hackerrank.com/domains/algorithms", "Beginner-friendly progressive problem sets.", "Practice & Coding Challenges"),
      DIRECT_RESOURCES.ghJsAlgorithms
    );
  }

  // Deduplicate by id and exclude anything already featured in Main Recommended Resources
  const seen = new Set<string>();
  return pool.filter((r) => {
    if (!r || seen.has(r.id) || mainIds.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

