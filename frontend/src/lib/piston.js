// Code execution via the Judge0 CE public API.
// (The public Piston API became whitelist-only in Feb 2026, so every "Run" request was failing.)

const JUDGE0_API = import.meta.env.VITE_JUDGE0_URL || "https://ce.judge0.com";

const LANGUAGE_IDS = {
  javascript: 93, // Node.js 18.15.0
  python: 71, // Python 3.8.1
  java: 91, // JDK 17.0.6
};

// Judge0 compiles Java as Main.java and runs the `Main` class,
// so the starter code's `Solution` class is renamed before submitting.
function prepareSource(language, code) {
  if (language !== "java") return code;
  return code.replace(/\bpublic\s+class\s+Solution\b/g, "class Solution").replace(/\bSolution\b/g, "Main");
}

/**
 * @param {string} language - programming language
 * @param {string} code - source code to execute
 * @returns {Promise<{success:boolean, output?:string, error?: string}>}
 */
export async function executeCode(language, code) {
  const languageId = LANGUAGE_IDS[language];
  if (!languageId) return { success: false, error: `Unsupported language: ${language}` };

  try {
    const response = await fetch(
      `${JUDGE0_API}/submissions?base64_encoded=false&wait=true`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language_id: languageId, source_code: prepareSource(language, code) }),
      }
    );

    if (!response.ok) {
      return {
        success: false,
        error:
          response.status === 429
            ? "Too many runs in a short time. Wait a few seconds and try again."
            : `Execution service returned HTTP ${response.status}`,
      };
    }

    const data = await response.json();
    const stdout = data.stdout || "";
    const errorText = data.compile_output || data.stderr || "";

    // status 3 = Accepted; anything else is a compile error, runtime error or timeout
    if (data.status?.id !== 3 || errorText) {
      return {
        success: false,
        output: stdout,
        error: errorText || data.message || data.status?.description || "Execution failed",
      };
    }

    return { success: true, output: stdout || "No output" };
  } catch (error) {
    return { success: false, error: `Failed to execute code: ${error.message}` };
  }
}
