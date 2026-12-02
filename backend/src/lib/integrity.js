import Anthropic from "@anthropic-ai/sdk";

/*
 * Plagiarism / AI-authorship check for a candidate's code.
 *
 * Two layers:
 *  1. Heuristics (always on): how the code got into the editor (typed vs pasted, bulk inserts,
 *     typing speed) plus style tells common in AI-generated code.
 *  2. Claude (when ANTHROPIC_API_KEY is set on the server): reads the code, the problem and the
 *     editing telemetry and gives its own likelihood with reasons.
 *
 * Neither layer is proof — the result is a signal for the interviewer to follow up on.
 */

const MODEL = "claude-opus-5-5";

const AI_STYLE_PATTERNS = [
  [/time complexity|space complexity|O\([^)]*\)\s*(time|space)?/i, "Mentions time/space complexity in comments"],
  [/\b(approach|algorithm|intuition|explanation)\s*:/i, "Has an 'Approach/Intuition' style comment block"],
  [/\bstep\s*\d+\s*[:.)]/i, "Numbered 'Step 1, Step 2' comments"],
  [/\b(edge case|base case|handle the case)/i, "Explains edge cases in comments"],
  [/"""[\s\S]{40,}?"""|\/\*\*[\s\S]{40,}?\*\//, "Long docstring / JSDoc block"],
  [/@param|@return|Args:|Returns:/, "Formal parameter/return documentation"],
  [/\b(initialize|iterate through|traverse|we (can|need to|use))\b/i, "Tutorial-style narration in comments"],
];

const commentLines = (code) =>
  code.split("\n").filter((l) => /^\s*(\/\/|#|\*|\/\*)/.test(l)).length;

function heuristicCheck({ code = "", stats = {} }) {
  const reasons = [];
  let score = 0;

  const typed = stats.typedChars || 0;
  const pasted = stats.pastedChars || 0;
  const external = stats.externalPastes || 0;
  const bulk = stats.bulkInserts || 0;
  const total = typed + pasted;

  if (total > 0) {
    const pasteRatio = pasted / total;
    if (pasteRatio >= 0.6) {
      score += 45;
      reasons.push(`${Math.round(pasteRatio * 100)}% of the code was pasted, not typed`);
    } else if (pasteRatio >= 0.3) {
      score += 25;
      reasons.push(`${Math.round(pasteRatio * 100)}% of the code was pasted`);
    }
  }
  if (external > 0) {
    score += Math.min(20, external * 8);
    reasons.push(`${external} paste${external > 1 ? "s" : ""} from outside the editor (largest ${stats.largestPaste || 0} chars)`);
  }
  if (bulk > 0) {
    score += Math.min(20, bulk * 10);
    reasons.push(`${bulk} large block${bulk > 1 ? "s" : ""} of code appeared without typing or pasting`);
  }
  if (stats.activeMs > 0 && typed > 200) {
    const cpm = typed / (stats.activeMs / 60000);
    if (cpm > 400) {
      score += 15;
      reasons.push(`Very fast typing (${Math.round(cpm)} chars/min)`);
    }
  }

  const lines = code.split("\n").filter((l) => l.trim()).length;
  const styleHits = AI_STYLE_PATTERNS.filter(([re]) => re.test(code)).map(([, why]) => why);
  if (styleHits.length) {
    score += Math.min(25, styleHits.length * 8);
    reasons.push(...styleHits);
  }
  if (lines >= 8 && commentLines(code) / lines > 0.35) {
    score += 10;
    reasons.push("Unusually heavy commenting for a timed interview");
  }

  if (!reasons.length) reasons.push("Code was typed in the editor and shows no common AI tells");
  return { score: Math.min(100, score), reasons };
}

const verdictFor = (score) => (score >= 65 ? "likely_ai" : score >= 35 ? "possibly_ai" : "likely_human");

const SCHEMA = {
  type: "object",
  properties: {
    ai_likelihood: { type: "integer", description: "0-100 chance the code was written by an AI tool or copied" },
    verdict: { type: "string", enum: ["likely_human", "possibly_ai", "likely_ai"] },
    reasons: { type: "array", items: { type: "string" }, description: "2-5 short, specific observations" },
  },
  required: ["ai_likelihood", "verdict", "reasons"],
  additionalProperties: false,
};

async function claudeCheck({ code, language, problem, stats, heuristic }) {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  const telemetry = [
    `typed characters: ${stats.typedChars || 0}`,
    `pasted characters: ${stats.pastedChars || 0}`,
    `pastes from outside the editor: ${stats.externalPastes || 0} (largest ${stats.largestPaste || 0} chars)`,
    `large inserts without typing/pasting: ${stats.bulkInserts || 0}`,
    `active editing time: ${Math.round((stats.activeMs || 0) / 1000)}s`,
  ].join("\n");

  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system:
      "You review code written during a live technical interview and estimate whether the candidate wrote it " +
      "themselves or got it from an AI assistant or another source. Weigh the editing telemetry heavily: code that " +
      "was typed gradually is strong evidence of human authorship, large pastes are strong evidence against. " +
      "Style alone (clean code, good names) is weak evidence — strong candidates write clean code too. " +
      "Be specific and fair; this is a signal for the interviewer, not a verdict.",
    messages: [
      {
        role: "user",
        content:
          `Problem: ${problem || "unknown"}\nLanguage: ${language || "unknown"}\n\n` +
          `Editing telemetry:\n${telemetry}\n\nHeuristic signals already found:\n- ${heuristic.reasons.join("\n- ")}\n\n` +
          `Candidate's code:\n\`\`\`\n${code}\n\`\`\``,
      },
    ],
  });

  if (response.stop_reason === "refusal") return null;
  const text = response.content.find((b) => b.type === "text")?.text;
  if (!text) return null;
  const parsed = JSON.parse(text);
  return {
    score: Math.max(0, Math.min(100, Math.round(parsed.ai_likelihood))),
    verdict: parsed.verdict,
    reasons: parsed.reasons?.slice(0, 6) || [],
  };
}

export async function analyzeCode({ code, language, problem, stats = {} }) {
  const heuristic = heuristicCheck({ code, stats });
  let ai = null;
  let aiError = null;

  if (process.env.ANTHROPIC_API_KEY && code.trim()) {
    try {
      ai = await claudeCheck({ code, language, problem, stats, heuristic });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) aiError = "AI review is busy, try again in a moment";
      else if (error instanceof Anthropic.AuthenticationError) aiError = "AI review key is invalid";
      else if (error instanceof Anthropic.APIError) aiError = `AI review failed (${error.status ?? "network"})`;
      else aiError = "AI review returned an unexpected answer";
      console.error("Claude integrity check failed:", error);
    }
  }

  // Claude's read leads when we have it; the telemetry-based score keeps it honest
  const score = ai ? Math.round(ai.score * 0.6 + heuristic.score * 0.4) : heuristic.score;
  return {
    score,
    verdict: verdictFor(score),
    engine: ai ? "claude+heuristics" : "heuristics",
    heuristicScore: heuristic.score,
    heuristicReasons: heuristic.reasons,
    aiScore: ai?.score ?? null,
    aiReasons: ai?.reasons ?? [],
    aiError,
    checkedAt: new Date().toISOString(),
  };
}
