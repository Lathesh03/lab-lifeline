import { concreteTokens, textHasToken, type ErrorFacts } from "@/lib/hints/facts";
import type { HintLevel } from "@/lib/types";

export type HintProblem = "full-answer" | "repeat" | "ungrounded" | "no-shape" | "wrong-cause";

const SHAPE_MARKERS = [
  "statement",
  "inbound",
  "execute bit",
  "from your current",
  "security tab",
  "change only that",
  "point the command",
  "an admin",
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
  /\bsetenforce\b/i,
  /\bchcon\b/i,
  /\bsemanage\b/i,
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
  if (wrongCause(hint, facts)) return "wrong-cause";
  if (facts.kind === "selinux" && !/selinux|avc|audit/i.test(hint)) return "wrong-cause";
  if (facts.laterFailure && !mentionsLater(hint, facts.laterFailure, request.level)) {
    return request.level >= 3 ? "no-shape" : "ungrounded";
  }
  if (request.level === 1) {
    if (facts.principal && textHasToken(hint, facts.principal)) return "ungrounded";
    return null;
  }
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
  if (facts.kind === "linux-permission" && /file system/i.test(hint)) return "no-shape";
  return null;
}

export function steersToMissingAllow(hint: string): boolean {
  return /check the iam policy|statement to add|allows only|add an allow on|missing allow on the/i.test(hint);
}

export function wrongCause(hint: string, facts: ErrorFacts): boolean {
  if (facts.denyKind === "explicit" && steersToMissingAllow(hint)) return true;
  if (facts.principalKind === "assumed-role" || facts.principalKind === "role") {
    if (/\biam user\b/i.test(hint)) return true;
    if (/\bthe user\b/i.test(hint) && !/\bnot (?:on |at )?(?:an iam |a )?user\b/i.test(hint)) return true;
  }
  return false;
}

function mentionsLater(
  hint: string,
  later: NonNullable<ErrorFacts["laterFailure"]>,
  level: HintLevel,
): boolean {
  const text = hint.toLowerCase();
  const named = text.includes(later.name.toLowerCase()) || /later failure|second exception|another exception/.test(text);
  if (!named) return false;
  if (level < 3) return true;
  if (later.resource && textHasToken(hint, later.resource)) return true;
  if (later.note && /region|kms|not allowed|key/.test(text)) return true;
  return !later.resource && !later.note;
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
