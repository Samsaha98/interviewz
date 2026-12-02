/*
 * Builds a full problem (starter code in every language + expected output) from a compact spec:
 *
 *   { id, title, difficulty, category, text, notes?, constraints, explain?,
 *     fn, params: [[name, type]], ret: type, tests: [{ args: [...], expected }] }
 *
 * Types: "int" | "bool" | "string" | "int[]" | "int[][]" | "string[]" | "List<int>" | "List<List<int>>"
 *
 * Every language prints results in the same shape (strings in double quotes, arrays as
 * [1, 2], booleans as true/false), so one expected output works for all three after the
 * usual whitespace normalisation.
 */

const isArray = (t) => t.endsWith("[]") || t.startsWith("List<");

/* ---------- literals ---------- */

const jsLiteral = (v) => JSON.stringify(v).replace(/,/g, ", ");

const pyLiteral = (v) => (typeof v === "boolean" ? (v ? "True" : "False") : jsLiteral(v));

function javaLiteral(v, type) {
  switch (type) {
    case "int[]":
      return `new int[]{${v.join(", ")}}`;
    case "int[][]":
      return `new int[][]{${v.map((r) => `{${r.join(", ")}}`).join(", ")}}`;
    case "string[]":
      return `new String[]{${v.map((s) => JSON.stringify(s)).join(", ")}}`;
    case "string":
      return JSON.stringify(v);
    default:
      return String(v);
  }
}

/* ---------- display ---------- */

// how a value looks in examples and in the expected output
export const formatValue = (v) => JSON.stringify(v);

const JAVA_TYPES = {
  int: "int",
  bool: "boolean",
  string: "String",
  "int[]": "int[]",
  "int[][]": "int[][]",
  "string[]": "String[]",
  "List<int>": "List<Integer>",
  "List<List<int>>": "List<List<Integer>>",
};

const JAVA_DEFAULT = {
  int: "0",
  bool: "false",
  string: '""',
  "int[]": "new int[0]",
  "int[][]": "new int[0][0]",
  "List<int>": "new ArrayList<>()",
  "List<List<int>>": "new ArrayList<>()",
};

/* ---------- starter code ---------- */

function jsStarter(spec) {
  const args = spec.params.map(([n]) => n).join(", ");
  const print = (call) => (spec.ret === "string" || isArray(spec.ret) ? `JSON.stringify(${call})` : call);
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map(jsLiteral).join(", ")})`;
      return `console.log(${print(call)}); // Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `function ${spec.fn}(${args}) {\n  // Write your solution here\n  \n}\n\n// Test cases\n${tests}`;
}

function pyStarter(spec) {
  const args = spec.params.map(([n]) => n).join(", ");
  const print = (call) => {
    if (spec.ret === "bool") return `str(${call}).lower()`;
    if (spec.ret === "string") return `'"' + str(${call}) + '"'`;
    return call;
  };
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map(pyLiteral).join(", ")})`;
      return `print(${print(call)})  # Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `def ${spec.fn}(${args}):\n    # Write your solution here\n    pass\n\n# Test cases\n${tests}`;
}

function javaStarter(spec) {
  const params = spec.params.map(([n, t]) => `${JAVA_TYPES[t]} ${n}`).join(", ");
  const print = (call) => {
    if (spec.ret === "string") return `"\\"" + ${call} + "\\""`;
    if (spec.ret === "int[]") return `Arrays.toString(${call})`;
    if (spec.ret === "int[][]") return `Arrays.deepToString(${call})`;
    return call;
  };
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map((a, i) => javaLiteral(a, spec.params[i][1])).join(", ")})`;
      return `        System.out.println(${print(call)}); // Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `import java.util.*;

class Solution {
    public static ${JAVA_TYPES[spec.ret]} ${spec.fn}(${params}) {
        // Write your solution here

        return ${JAVA_DEFAULT[spec.ret]};
    }

    public static void main(String[] args) {
${tests}
    }
}`;
}

/* ---------- problem ---------- */

export function buildProblem(spec) {
  const expected = spec.tests.map((t) => formatValue(t.expected)).join("\n");
  return {
    id: spec.id,
    title: spec.title,
    difficulty: spec.difficulty,
    category: spec.category,
    description: { text: spec.text, notes: spec.notes || [] },
    examples: spec.tests.slice(0, 3).map((t, i) => ({
      input: spec.params.map(([n], j) => `${n} = ${formatValue(t.args[j])}`).join(", "),
      output: formatValue(t.expected),
      ...(spec.explain?.[i] ? { explanation: spec.explain[i] } : {}),
    })),
    constraints: spec.constraints || [],
    starterCode: {
      javascript: jsStarter(spec),
      python: pyStarter(spec),
      java: javaStarter(spec),
    },
    expectedOutput: { javascript: expected, python: expected, java: expected },
  };
}
