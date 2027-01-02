import { extractErrorFacts, unusedTokens, type ErrorFacts } from "@/lib/hints/facts";
import { buildLadder } from "@/lib/hints/ladder";
import { looksLikeFullAnswer, reviewHint, type HintProblem } from "@/lib/hints/review";
import type { HintRequest, HintResult } from "@/lib/hints/types";

export const HINT_INSTRUCTIONS = `You are a lab coach for adult bootcamp learners.
Reply with one JSON object and no markdown.
Keys: "explanation" (1 or 2 plain sentences), "hint" (one hint at the requested level only), "category" (a short label such as "IAM permission denied").

Each level must be clearly more specific than the one before, using details that appear in the lab output. Do not invent names, ARNs, ports, or addresses.

Level 1 names the area only (IAM, a security group, file permissions, the Docker service). Do not name the specific action, ARN, port, principal, IAM user, or the edit to make.
Level 2 names the exact thing from the error: the action, resource, principal, port, path, or rule. Do not describe the edit yet.
Level 3 shows the shape of the fix in words: where to change it, and the outline. For a missing Allow, that is an Allow statement for that one action and resource on that user or role. For a timeout to an EC2 address on port 22, that is an inbound rule for that port from the learner's current IP on the EC2 Security tab. For a script, name that file and the execute bit. Do not say "in the file system". It is still not a full answer.

When the facts say explicit deny, or the blocking policy is a service control policy, a resource-based policy, a permissions boundary, or a session policy: do not tell the learner to add an Allow. An Allow cannot override that. Level 1 says it is an explicit deny, not a missing Allow. Level 2 names the policy type written in the error, plus the action and the caller. Level 3 names the place to look (AWS Organizations for a service control policy, the resource's policy, the permissions boundary, or the session policy) and says an admin may need to change it.
An assumed-role ARN is an IAM role, not a user. Do not call that caller a user.
If the facts include an SELinux audit denial, say SELinux denied it. Do not treat that log as an ordinary file-mode problem, and do not ignore a later Permission denied line.
If a later failure is listed, mention it at every level. Level 1 says there is a later failure. Level 2 names that exception and its action. Level 3 names the resource or region to check. Do not describe only the first exception.

Never paraphrase an earlier hint. "Check the IAM policy attached to dev-deploy-bot" and "Check the IAM policy attached to the dev-deploy-bot user" are the same hint. A timeout to an EC2 address on port 22 is not "check the network" or "make sure the host is reachable".

Do not include a JSON policy, a complete command, a CLI invocation, or a policy that allows every action.
Do not invent employer names. Do not repeat secrets. If the text has no real error, say so and hint the learner to read the first error line.`;

export function buildHintPrompt(request: HintRequest, facts: ErrorFacts = extractErrorFacts(request.scrubbedText)): {
  instructions: string;
  prompt: string;
} {
  const unused = unusedTokens(request.priorHints, facts);
  const lines = [
    `Topic: ${request.topic ?? "unspecified"}`,
    `Write hint level ${request.level} only.`,
    levelTask(request.level, unused, facts),
    "",
    factBlock(facts),
    "",
    priorBlock(request.priorHints),
    "",
    "Scrubbed lab output:",
    request.scrubbedText,
  ];
  return { instructions: HINT_INSTRUCTIONS, prompt: lines.join("\n") };
}

export function buildRetryPrompt(
  request: HintRequest,
  facts: ErrorFacts,
  rejected: string | null,
  problem: HintProblem,
): { instructions: string; prompt: string } {
  const unused = unusedTokens(request.priorHints, facts);
  const lines = [
    `Topic: ${request.topic ?? "unspecified"}`,
    `Write hint level ${request.level} again. The previous draft was rejected.`,
    reasonLine(problem, unused, facts),
    rejected ? `Rejected hint: ${rejected}` : "The previous draft was not valid JSON.",
    "Return the same JSON object. The hint must not paraphrase an earlier hint, and it must not be a command or a JSON policy.",
    "",
    factBlock(facts),
    "",
    priorBlock(request.priorHints),
    "",
    "Scrubbed lab output:",
    request.scrubbedText,
  ];
  return { instructions: HINT_INSTRUCTIONS, prompt: lines.join("\n") };
}

export function ladderResult(request: HintRequest): HintResult {
  const ladder = buildLadder(request.scrubbedText, request.topic);
  return clampResult({
    explanation: ladder.explanation,
    hint: ladder.hints[request.level - 1] ?? ladder.hints[2],
    category: ladder.category,
  });
}

/**
 * One model call, plus a single retry when the draft repeats an earlier hint,
 * ignores the error's details, or pastes a full answer. A second miss is replaced
 * with the grounded ladder so the learner still gets a stronger hint.
 */
export async function generateTieredHint(
  request: HintRequest,
  complete: (input: { instructions: string; prompt: string }) => Promise<string>,
): Promise<HintResult> {
  const facts = extractErrorFacts(request.scrubbedText);
  const grounded = ladderResult(request);
  const firstText = await complete(buildHintPrompt(request, facts));
  const first = tryParseHint(firstText);
  if (first && acceptable(first, request, facts)) return clampResult(first);

  const problem = first ? (reviewHint(first.hint, request, facts) ?? "full-answer") : "ungrounded";
  const secondText = await complete(buildRetryPrompt(request, facts, first?.hint ?? null, problem));
  const second = tryParseHint(secondText);
  if (second && acceptable(second, request, facts)) return clampResult(second);

  const kept = second ?? first;
  if (!kept) return grounded;
  return clampResult({
    explanation: grounded.explanation,
    hint: grounded.hint,
    category: grounded.category,
  });
}

function acceptable(result: HintResult, request: HintRequest, facts: ErrorFacts): boolean {
  return reviewHint(result.hint, request, facts) === null && !looksLikeFullAnswer(result.explanation);
}

export function tryParseHint(text: string): HintResult | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const candidate = parseJson(trimmed) ?? parseJson(sliceObject(trimmed));
  if (!candidate || typeof candidate !== "object") return null;
  const record = candidate as Record<string, unknown>;
  const explanation = stringField(record.explanation);
  const hint = stringField(record.hint);
  const category = stringField(record.category);
  if (!explanation || !hint || !category) return null;
  return { explanation, hint, category };
}

function levelTask(level: HintRequest["level"], unused: string[], facts: ErrorFacts): string {
  if (facts.denyKind === "explicit") {
    if (level === 1) {
      return "Say this is an explicit deny, not a missing Allow. Do not name the action yet. Do not tell the learner to add an Allow or to only check the IAM policy on the caller.";
    }
    if (level === 2) {
      const detail = unused.length > 0 ? unused.join(", ") : "the action and the caller";
      return `Name the deny source written in the error. Include at least one of: ${detail}. If the caller is an assumed role, say role, not user.`;
    }
    return "Name where an admin looks for that deny (AWS Organizations for a service control policy, the resource policy, the permissions boundary, or the session policy). Say an admin may need to change it. Do not prescribe an Allow.";
  }
  if (facts.principalKind === "assumed-role" && level === 1) {
    return "Name the area only: a missing Allow on the IAM role, not on a user. Do not name the action or the role name yet.";
  }
  if (level === 1) {
    return unused.length > 0
      ? `Name the area only. Do not mention these yet: ${unused.join(", ")}.`
      : "Name the area only. Do not name a specific action, ARN, port, or file path.";
  }
  if (level === 2) {
    return unused.length > 0
      ? `Name the exact thing. Include at least one detail earlier hints left out: ${unused.join(", ")}.`
      : "Name what to compare in the policy or rule. Do not paraphrase the earlier hint.";
  }
  return "Show the shape of the fix in one or two sentences: where to change it, and the outline of that change. For a script, name the file and the execute bit. Do not say in the file system. Do not write JSON or a command.";
}

function reasonLine(problem: HintProblem, unused: string[], facts: ErrorFacts): string {
  if (problem === "full-answer") {
    return "It included a command or a policy the learner could paste. Describe the shape in words instead.";
  }
  if (problem === "wrong-cause" && facts.kind === "selinux") {
    return "It ignored the SELinux audit denial. Say SELinux denied the action, and use the permission and file name from the audit line.";
  }
  if (problem === "wrong-cause") {
    return facts.denyKind === "explicit"
      ? "It treated an explicit deny as a missing Allow. Say an Allow cannot override it, and name the policy type written in the error. If the caller is an assumed role, name the role, not a user."
      : "It called a role a user. The fix is on the IAM role.";
  }
  if (problem === "no-shape") {
    return "It did not show where to make the change or the outline of that change.";
  }
  if (problem === "repeat") {
    return "It paraphrased an earlier hint. Add a new detail from the error.";
  }
  const detail = unused.length > 0 ? unused.join(", ") : "the action, resource, port, or path";
  const later = facts.laterFailure ? ` Also mention the later failure ${facts.laterFailure.name}.` : "";
  return `It did not use a new detail from the error. Include at least one of: ${detail}.${later}`;
}

function factBlock(facts: ErrorFacts): string {
  const rows: string[] = [];
  if (facts.code) rows.push(`- code: ${facts.code}`);
  if (facts.action) rows.push(`- action: ${facts.action}`);
  if (facts.operation) rows.push(`- operation: ${facts.operation}`);
  if (facts.principal) rows.push(`- principal: ${facts.principal}`);
  if (facts.principalKind) rows.push(`- principal kind: ${facts.principalKind}`);
  if (facts.denyKind) {
    rows.push(
      `- decision: ${facts.denyKind === "explicit" ? "explicit deny (do not add an Allow)" : "missing allow on the caller"}`,
    );
  }
  if (facts.denySources.length > 0) rows.push(`- deny sources: ${facts.denySources.join(", ")}`);
  if (facts.laterFailure) {
    const later = facts.laterFailure;
    rows.push(
      `- later failure: ${later.name}${later.action ? ` ${later.action}` : ""}${later.resource ? ` on ${later.resource}` : ""}${later.note ? ` (${later.note})` : ""}`,
    );
  }
  if (facts.resource) rows.push(`- resource: ${facts.resource}`);
  if (facts.host) rows.push(`- host: ${facts.host}`);
  if (facts.port) rows.push(`- port: ${facts.port}`);
  if (facts.path) rows.push(`- path: ${facts.path}`);
  if (facts.image) rows.push(`- image: ${facts.image}`);
  if (facts.socket) rows.push(`- socket: ${facts.socket}`);
  if (facts.selinuxPermission) rows.push(`- selinux permission: ${facts.selinuxPermission}`);
  if (facts.selinuxName) rows.push(`- selinux file: ${facts.selinuxName}`);
  if (facts.selinuxTarget) rows.push(`- selinux target type: ${facts.selinuxTarget}`);
  if (facts.selinuxEnforcing) rows.push("- selinux: enforcing");
  if (rows.length === 0) return "Facts copied from the error: none. Do not invent any.";
  return ["Facts copied from the error. Use these. Do not invent others.", ...rows].join("\n");
}

function priorBlock(prior: string[]): string {
  if (prior.length === 0) return "There are no earlier hints.";
  return ["Earlier hints. Do not paraphrase any of them.", ...prior.map((hint, index) => `${index + 1}. ${hint}`)].join(
    "\n",
  );
}

function parseJson(text: string | null): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function sliceObject(text: string): string | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return text.slice(start, end + 1);
}

function stringField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function clampResult(result: HintResult): HintResult {
  return {
    explanation: result.explanation.slice(0, 600),
    hint: result.hint.slice(0, 800),
    category: result.category.slice(0, 80),
  };
}
