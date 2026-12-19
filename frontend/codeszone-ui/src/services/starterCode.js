// Starter code for the competition editor. Test cases feed the program through standard input and
// compare what it prints, so every template reads stdin and prints the answer.
// (Same rules as the practice problem page.)

export const DEFAULT_CODE = {
  java:
    "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // read the input and print the answer\n    }\n}\n",
  python: "import sys\n\ndata = sys.stdin.read().split()\n# read the input and print the answer\n",
  cpp:
    "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // read the input and print the answer\n    return 0;\n}\n",
  javascript:
    "const lines = require(\"fs\").readFileSync(0, \"utf8\").split(\"\\n\");\n// read the input and print the answer\n"
};

// A starter written in the "class Solution { int[] twoSum(...) }" style has no entry point,
// so it can never run in the judge. Those are replaced by the templates above.
const RUNNABLE = {
  java: /\bvoid\s+main\s*\(/,
  cpp: /\bint\s+main\s*\(/,
  python: /input\s*\(|sys\.stdin/,
  javascript: /readFileSync|readline|process\.stdin/
};

export function starterFor(problem, lang) {
  const fromProblem = {
    java: problem?.javaStarterCode,
    python: problem?.pythonStarterCode,
    cpp: problem?.cppStarterCode,
    javascript: problem?.javascriptStarterCode
  }[lang];
  const runnable = !RUNNABLE[lang] || RUNNABLE[lang].test(fromProblem || "");
  return fromProblem && runnable ? fromProblem : DEFAULT_CODE[lang] || "";
}
