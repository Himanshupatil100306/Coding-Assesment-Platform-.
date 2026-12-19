// Builds a hint from the judge's answer for the user's last attempt, looking at the user's OWN code.
// Returns an object for the page to show (all texts go through the i18n dictionary):
//   { key, vars }                       the main message
//   whereKey + where { line, code }     (optional) the line of the user's code the hint is about
//   snippet                             (optional) a short example of how to fix it, in the user's language
// or null when there is nothing to say (the attempt was accepted).
//
// result: the response of /dashboard/run or /dashboard/submit (plus usedCode / usedLanguage)

const NUMBER = /^-?\d+(\.\d+)?$/;
const tokens = (s) => (s || "").trim().split(/\s+/).filter(Boolean);
const oneLine = (s, max = 60) => {
  const text = (s || "").trim().replace(/\s*\n\s*/g, " / ");
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

// ----------------------------------------------------------------------------- reading the user's code

const READ = /\.nextInt\(|\.nextLong\(|\.nextLine\(|\.next\(|\.readLine\(|\binput\s*\(|\bcin\s*>>|readFileSync|getline\s*\(/;
const PRINT = /System\.out\.print|\bprint\s*\(|\bcout\b|console\.log|println!|print!|Console\.Write|printf\s*\(/;

const lineOf = (code, index) => code.slice(0, index).split("\n").length;
const lineText = (code, n) => oneLine((code.split("\n")[n - 1] || "").trim(), 80);
const where = (code, line) => ({ line, code: lineText(code, line) });

// The first statement of the program that reads input, when it is "read a number and use it as the size".
const COUNT_READ = {
  java: /\b(?:int|long)\s+(\w+)\s*=\s*\w+\.nextInt\(\)\s*;/,
  cpp: /\bcin\s*>>\s*(\w+)\s*;/
};
// The first statement reads the WHOLE first line and turns it into a single number.
const WHOLE_LINE = {
  java: /\b(?:int|long)\s+(\w+)\s*=\s*(?:Integer|Long)\.parse(?:Int|Long)\(\s*\w+\.(?:readLine|nextLine)\(\)(?:\s*\.trim\(\))?\s*\)/,
  python: /\b(\w+)\s*=\s*int\(\s*input\(\)\s*\)/,
  javascript: /\b(?:const|let|var)\s+(\w+)\s*=\s*(?:Number|parseInt)\(\s*\w+\[0\](?:\.trim\(\))?\s*\)/
};

const usedAsLength = (code, v) =>
  new RegExp(`\\[\\s*${v}\\s*\\]|<\\s*=?\\s*${v}\\b|\\(\\s*${v}\\s*\\)|range\\(\\s*${v}\\s*\\)`).test(code);

// How to read "first line = the values, second line = one value" in each language.
const READ_SNIPPET = {
  java:
    'String[] parts = sc.nextLine().trim().split("\\\\s+");\nint[] nums = new int[parts.length];\nfor (int i = 0; i < parts.length; i++) nums[i] = Integer.parseInt(parts[i]);\nint target = Integer.parseInt(sc.nextLine().trim());',
  python: "nums = list(map(int, input().split()))\ntarget = int(input())",
  cpp:
    "string line; getline(cin, line);\nstringstream ss(line);\nvector<int> nums; int x;\nwhile (ss >> x) nums.push_back(x);\nint target; cin >> target;",
  javascript:
    'const lines = require("fs").readFileSync(0, "utf8").split("\\n");\nconst nums = lines[0].trim().split(/\\s+/).map(Number);\nconst target = Number(lines[1]);'
};

const PRINT_SNIPPET = {
  java: "System.out.println(answer);",
  python: "print(answer)",
  cpp: "cout << answer << endl;",
  javascript: "console.log(answer);",
  csharp: "Console.WriteLine(answer);",
  rust: 'println!("{}", answer);'
};

// Does the program read the input the way the test case is laid out? Returns a hint or null.
function inputReadingHint(code, language, input) {
  const lines = (input || "").replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  if (!lines.length) return null;
  const first = lines[0].trim().split(/\s+/);
  if (first.length < 2) return null; // the first line is a single value, nothing to compare

  const firstRead = code.search(READ);
  if (firstRead < 0) return null;
  const isFirstRead = (m) => m && m.index <= firstRead && firstRead < m.index + m[0].length;

  // Is it the shape  "values on line 1, one value on line 2"?  Then we can show a ready-made fix.
  const twoLines = lines.length === 2 && lines[1].trim().split(/\s+/).length === 1;
  const snippet = twoLines ? READ_SNIPPET[language] : undefined;

  const whole = WHOLE_LINE[language] && code.match(WHOLE_LINE[language]);
  if (isFirstRead(whole)) {
    const line = lineOf(code, whole.index);
    return {
      key: "hint.inputWholeLine",
      vars: { line, code: lineText(code, line), firstLine: lines[0].trim(), count: first.length },
      snippet
    };
  }

  const count = COUNT_READ[language] && code.match(COUNT_READ[language]);
  if (isFirstRead(count) && usedAsLength(code, count[1]) && /^\d+$/.test(first[0]) && Number(first[0]) !== first.length - 1) {
    const line = lineOf(code, count.index);
    // Replay what the program receives: the first number is taken as the length, the next numbers as the array.
    const all = tokens(input);
    const n = Number(all[0]);
    const arr = all.slice(1, 1 + n);
    const next = all[1 + n];
    const vars = {
      line,
      code: lineText(code, line),
      firstLine: lines[0].trim(),
      n,
      arr: `[${arr.join(", ")}]`
    };
    if (next === undefined || arr.length < n) {
      return { key: "hint.inputMismatchEnd", vars, snippet };
    }
    return { key: "hint.inputMismatch", vars: { ...vars, next }, snippet };
  }
  return null;
}

// ----------------------------------------------------------------------------- compile errors

function compileHint(err, language) {
  const lineMatch = err.match(/\.[a-z]+[:(](\d+)/i) || err.match(/line (\d+)/i);
  const line = lineMatch ? lineMatch[1] : "?";

  if (language === "python" && /SyntaxError|IndentationError|TabError/.test(err)) {
    return { key: "hint.compilePython", vars: { line } };
  }
  if (/cannot find symbol|undeclared|not declared in this scope|cannot find (value|function)/i.test(err)) {
    const sym =
      err.match(/symbol:\s*(?:variable|method|class)\s+([A-Za-z_$][\w$]*)/) ||
      err.match(/[‘'`"]([A-Za-z_$][\w$]*)[’'`"] (?:was not declared|does not name)/);
    return { key: "hint.compileSymbol", vars: { line, symbol: sym ? sym[1] : "?" } };
  }
  if (/incompatible types|cannot be converted|mismatched types|invalid conversion/i.test(err)) {
    return { key: "hint.compileTypes", vars: { line } };
  }
  if (/reached end of file|class, interface, enum, or record expected|expected '\}'|unbalanced|never closed|unexpected end/i.test(err)) {
    return { key: "hint.compileBraces", vars: {} };
  }
  if (/';' expected|expected ';'|'\)' expected|expected '\)'|expected .* before/i.test(err)) {
    return { key: "hint.compileSemicolon", vars: { line } };
  }
  return { key: "hint.compileGeneric", vars: { line } };
}

// ----------------------------------------------------------------------------- crashes

// The line of the USER's code where the program crashed, taken from the error output.
function crashLine(error) {
  const java = error.match(/\bat\s+(?!java\.|jdk\.|sun\.)[^\s(]+\(\w+\.java:(\d+)\)/);
  if (java) return Number(java[1]);
  const py = [...error.matchAll(/solution\.py", line (\d+)/g)];
  if (py.length) return Number(py[py.length - 1][1]);
  const js = error.match(/solution\.js:(\d+)/);
  if (js) return Number(js[1]);
  return 0;
}

function runtimeHint(error, code) {
  let hint;
  if (/NoSuchElement|InputMismatch|EOFError|out of data|end of file/i.test(error)) hint = { key: "hint.inputRead", vars: {} };
  else if (/IndexOutOfBounds|IndexError|out of range|out_of_range|StringIndexOutOfBounds/i.test(error)) hint = { key: "hint.index", vars: {} };
  else if (/NumberFormat|ValueError|invalid literal/i.test(error)) hint = { key: "hint.parse", vars: {} };
  else if (/NullPointer|NoneType/i.test(error)) hint = { key: "hint.nullPointer", vars: {} };
  else if (/ZeroDivision|by zero/i.test(error)) hint = { key: "hint.zeroDiv", vars: {} };
  else {
    const first = (error.split("\n").find((l) => l.trim()) || "").trim();
    hint = { key: "hint.runtimeGeneric", vars: { error: first.slice(0, 120) } };
  }
  const line = crashLine(error);
  if (line > 0) return { ...hint, whereKey: "hint.atLine", where: where(code, line) };
  return hint;
}

// ----------------------------------------------------------------------------- wrong output

function wrongAnswerHint(failed, code, language) {
  const actual = (failed.actualOutput || "").trim();
  const expected = (failed.expectedOutput || "").trim();

  // Where the program prints its answer, so the user knows which line produced the wrong output.
  const printAt = code.search(PRINT);
  const printWhere = printAt >= 0 ? { whereKey: "hint.printLine", where: where(code, lineOf(code, printAt)) } : {};

  if (!actual) return { key: "hint.noOutput", vars: {}, ...printWhere };

  const a = tokens(actual);
  const e = tokens(expected);
  let hint;
  if (a.length === e.length && a.every((x, i) => x === e[i])) hint = { key: "hint.spacing", vars: {} };
  else if (a.length === e.length && [...a].sort().join(" ") === [...e].sort().join(" ")) hint = { key: "hint.order", vars: {} };
  else if (a.length === e.length && a.every((x, i) => NUMBER.test(x) && NUMBER.test(e[i]) && Math.abs(Number(x) - Number(e[i])) === 1)) {
    hint = { key: "hint.offByOne", vars: {} };
  } else if (expected && actual.includes(expected) && actual.length > expected.length) hint = { key: "hint.extraText", vars: {} };
  else if (a.length !== e.length) hint = { key: "hint.count", vars: { actual: a.length, expected: e.length } };
  else {
    hint = {
      key: "hint.wrongGeneric",
      vars: { input: oneLine(failed.input), expected: oneLine(expected), actual: oneLine(actual) }
    };
  }
  return { ...hint, ...printWhere };
}

// ----------------------------------------------------------------------------- entry point

export function buildHint(result) {
  if (!result || result.kind !== "JUDGED" || result.status === "ACCEPTED") return null;

  const code = result.usedCode || "";
  const language = result.usedLanguage || "";

  if (result.compileError) return compileHint(result.compileError, language);

  // The judge feeds the test input through standard input, so a Java program needs a main method.
  if (language === "java" && !/\bvoid\s+main\s*\(/.test(code)) {
    return { key: "hint.noMain", vars: {} };
  }

  const results = result.testResults || [];
  const failed = results.find((r) => !r.passed);
  if (!failed) return { key: "hint.generic", vars: {} };
  if (failed.verdict === "TIME_LIMIT_EXCEEDED") return { key: "hint.timeLimit", vars: {} };

  // Hidden test cases never reveal their data, so we can only give a general hint.
  if (!failed.visible) return { key: "hint.hiddenFail", vars: { n: failed.number } };

  // 1) The program never prints anything at all.
  if (failed.verdict === "WRONG_ANSWER" && !PRINT.test(code)) {
    return { key: "hint.neverPrints", vars: {}, snippet: PRINT_SNIPPET[language] };
  }

  // 2) The program reads the input differently from how the test case is laid out.
  if (failed.verdict === "WRONG_ANSWER" || failed.verdict === "RUNTIME_ERROR") {
    const reading = inputReadingHint(code, language, failed.input);
    if (reading) return reading;
  }

  // 3) Otherwise look at the crash or at the difference between the outputs.
  if (failed.verdict === "RUNTIME_ERROR") return runtimeHint(failed.error || "", code);
  return wrongAnswerHint(failed, code, language);
}
