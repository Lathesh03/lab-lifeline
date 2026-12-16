export const MAX_INPUT_CHARS = 6000;

const PATTERNS: { name: string; re: RegExp }[] = [
  { name: "aws-access-key", re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  {
    name: "aws-secret",
    re: /(?:aws_secret_access_key|aws_session_token|secret_access_key)\s*[=:]\s*\S+/gi,
  },
  { name: "password", re: /(?:password|passwd|pwd)\s*[=:]\s*\S+/gi },
  { name: "bearer", re: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi },
  { name: "github-token", re: /\b(?:ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]+/g },
  { name: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]+/g },
  { name: "api-key", re: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { name: "email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
];

export type ScrubResult = {
  text: string;
  redacted: string[];
};

export function scrubSecrets(input: string): ScrubResult {
  const redacted: string[] = [];
  let text = input;
  for (const pattern of PATTERNS) {
    pattern.re.lastIndex = 0;
    if (!pattern.re.test(text)) continue;
    redacted.push(pattern.name);
    pattern.re.lastIndex = 0;
    text = text.replace(pattern.re, "[redacted]");
  }
  return { text, redacted };
}
