import { concreteTokens, textHasToken, type ErrorFacts } from "@/lib/hints/facts";
import type { HintLevel } from "@/lib/types";

export type HintProblem = "full-answer" | "repeat" | "ungrounded" | "no-shape";

const SHAPE_MARKERS = [
  "statement",
  "inbound",
  "execute bit",
  "from your current",
  "security tab",
  "change only that",
  "point the command",
];

const STOP = new Set(
  "a an the to of and or for on in is it that this your you with from was be are at its not do if so as by into than then".split(
    " ",
  ),
);

const FULL_ANSWER = [
  /"Effect"\s*:/,
  /"Action"\s*:/,
  /"Resource"\s*:/,
  /(^|\n)\s*aws\s+(iam|ec2|s3|lambda)\b/i,
  /(^|\n)\s*chmod\s+/i,
  /(^|\n)\s*sudo\s+/i,
  /\bsystemctl\s+(start|enable|restart)\b/i,
  /\bauthorize-security-group-ingress\b/i,
  /\bAdministratorAccess\b/,
  /\bAmazonEC2FullAccess\b/,
  /\battach-user-policy\b/i,
  /\bchmod\s+777\b/,
];

export function looksLikeFullAnswer(hint: string): boolean {
  return FULL_ANSWER.some((pattern) => pattern.test(hint));
}

export function hintsTooSimilar(left: string, right: string): boolean {
  const a = contentWords(left);
  const b = contentWords(right);
  if (a.length === 0 || b.length === 0) return false;
  const rightSet = new Set(b);
  const shared = a.filter((word) => rightSet.has(word)).length;
  return shared / Math.min(a.length, b.length) >= 0.8;
}

export function reviewHint(
  hint: string,
  request: { level: HintLevel; priorHints: string[] },
  facts: ErrorFacts,
): HintProblem | null {
  if (looksLikeFullAnswer(hint)) return "full-answer";
  if (request.level === 1) return null;
  const tokens = concreteTokens(facts);
  const fresh = tokens.filter(
    (token) => textHasToken(hint, token) && !request.priorHints.some((prior) => textHasToken(prior, token)),
  );
  if (request.level === 2) {
    if (tokens.length > 0 && fresh.length === 0) return "ungrounded";
    if (tokens.length === 0 && request.priorHints.some((prior) => hintsTooSimilar(hint, prior))) return "repeat";
    return null;
  }
  if (!hasNewShape(hint, request.priorHints)) return "no-shape";
  return null;
}

function hasNewShape(hint: string, prior: string[]): boolean {
  const priorBlob = prior.join("\n").toLowerCase();
  return SHAPE_MARKERS.some((marker) => {
    const needle = marker.toLowerCase();
    return hint.toLowerCase().includes(needle) && !priorBlob.includes(needle);
  });
}

function contentWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word.length > 2 && !STOP.has(word));
  return [...new Set(words)];
}
