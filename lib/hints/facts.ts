export type ErrorKind =
  | "ssh-timeout"
  | "docker-daemon"
  | "port-in-use"
  | "image-pull"
  | "iam"
  | "s3"
  | "linux-permission"
  | "missing-path"
  | "fallback";

export type ErrorFacts = {
  kind: ErrorKind;
  code: string | null;
  action: string | null;
  operation: string | null;
  principal: string | null;
  resource: string | null;
  host: string | null;
  port: string | null;
  path: string | null;
  image: string | null;
  socket: string | null;
};

const OPERATION_ACTIONS: Record<string, string> = {
  RunInstances: "ec2:RunInstances",
  StartInstances: "ec2:StartInstances",
  StopInstances: "ec2:StopInstances",
  TerminateInstances: "ec2:TerminateInstances",
  DescribeInstances: "ec2:DescribeInstances",
  AuthorizeSecurityGroupIngress: "ec2:AuthorizeSecurityGroupIngress",
  PutObject: "s3:PutObject",
  GetObject: "s3:GetObject",
  DeleteObject: "s3:DeleteObject",
  ListObjects: "s3:ListObjects",
  ListObjectsV2: "s3:ListObjectsV2",
  CreateBucket: "s3:CreateBucket",
  PutBucketPolicy: "s3:PutBucketPolicy",
  Invoke: "lambda:InvokeFunction",
  PassRole: "iam:PassRole",
};

export function classifyError(text: string): ErrorKind {
  if (isConnectionTimeout(text)) return "ssh-timeout";
  if (/cannot connect to the docker daemon|docker daemon|docker\.sock/i.test(text)) return "docker-daemon";
  if (/port is already allocated|address already in use/i.test(text)) return "port-in-use";
  if (/pull access denied|manifest unknown/i.test(text)) return "image-pull";
  if (/unauthorizedoperation|not authorized to perform|is not authorized/i.test(text)) return "iam";
  if (/accessdenied|access denied/i.test(text)) return "s3";
  if (/permission denied/i.test(text)) return "linux-permission";
  if (/no such file or directory/i.test(text)) return "missing-path";
  return "fallback";
}

export function isConnectionTimeout(text: string): boolean {
  if (!/timed out|timeout/i.test(text)) return false;
  return /\bssh\b|connect to host|\bport\s+\d{2,5}\b/i.test(text);
}

export function extractErrorFacts(text: string): ErrorFacts {
  const kind = classifyError(text);
  const operation = text.match(/calling the ([A-Za-z][A-Za-z0-9]+) operation/i)?.[1] ?? null;
  const explicit = text.match(/\b([a-z0-9]+):([A-Z][A-Za-z0-9]+)\b/);
  const action = explicit ? `${explicit[1]}:${explicit[2]}` : operation ? (OPERATION_ACTIONS[operation] ?? null) : null;
  const ssh = text.match(/connect to host (\S+) port (\d{1,5})/i);
  const host =
    kind === "ssh-timeout"
      ? (ssh?.[1]?.replace(/[.,;:]+$/, "") ?? text.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/)?.[1] ?? null)
      : null;
  const port =
    kind === "ssh-timeout"
      ? (ssh?.[2] ?? text.match(/\bport\s+(\d{1,5})\b/i)?.[1] ?? null)
      : kind === "port-in-use"
        ? (text.match(/0\.0\.0\.0:(\d{2,5})/)?.[1] ??
          text.match(/:(\d{2,5}):\s*bind/i)?.[1] ??
          text.match(/\bport\s+(\d{2,5})\b/i)?.[1] ??
          null)
        : null;

  return {
    kind,
    code: text.match(/\(([A-Z][A-Za-z]{3,})\)/)?.[1] ?? null,
    action,
    operation,
    principal: principalFrom(text),
    resource: resourceFrom(text),
    host,
    port,
    path:
      kind === "linux-permission" || kind === "missing-path"
        ? (text.match(/(\.\/[^\s:'"]+|~\/[^\s:'"]+|\/(?!var\/run\/docker\.sock)[^\s:'"]+)/)?.[1] ?? null)
        : null,
    image:
      kind === "image-pull"
        ? (text.match(/pull access denied for ([^\s,]+)/i)?.[1] ?? text.match(/manifest for ([^\s,]+)/i)?.[1] ?? null)
        : null,
    socket: kind === "docker-daemon" ? (text.match(/(\/var\/run\/docker\.sock)/)?.[1] ?? null) : null,
  };
}

export function concreteTokens(facts: ErrorFacts): string[] {
  const tokens: string[] = [];
  if (facts.action) tokens.push(facts.action);
  if (facts.operation && facts.operation !== facts.action) tokens.push(facts.operation);
  if (facts.resource) tokens.push(facts.resource);
  if (facts.principal) tokens.push(facts.principal);
  if (facts.host) tokens.push(facts.host);
  if (facts.port) tokens.push(facts.port);
  if (facts.path) tokens.push(facts.path);
  if (facts.image) tokens.push(facts.image);
  if (facts.socket) tokens.push(facts.socket);
  return tokens;
}

export function textHasToken(text: string, token: string): boolean {
  if (token.length <= 4) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "i").test(text);
  }
  return text.toLowerCase().includes(token.toLowerCase());
}

export function unusedTokens(prior: string[], facts: ErrorFacts): string[] {
  return concreteTokens(facts).filter((token) => !prior.some((hint) => textHasToken(hint, token)));
}

function principalFrom(text: string): string | null {
  const iam = text.match(/arn:aws:iam::\d{12}:(?:user|role)\/([A-Za-z0-9+=,.@_-]+)/);
  if (iam?.[1]) return iam[1];
  const assumed = text.match(/assumed-role\/([A-Za-z0-9+=,.@_-]+)\//);
  if (assumed?.[1]) return assumed[1];
  const named = text.match(/\bIAM\s+(?:user|role)\s+([A-Za-z0-9+=,.@_-]{2,})/i);
  if (named?.[1] && !/^arn$/i.test(named[1])) return named[1];
  return null;
}

function resourceFrom(text: string): string | null {
  const quoted = text.match(/on resource:\s*"([^"]+)"/i);
  if (quoted?.[1]) return trimEdge(quoted[1]);
  const arns = [...text.matchAll(/arn:aws:[a-z0-9-]+:[^\s"']+/gi)].map((match) => trimEdge(match[0]));
  return arns.find((arn) => !/:iam:|:user\/|:role\/|assumed-role/i.test(arn)) ?? null;
}

function trimEdge(value: string): string {
  return value.replace(/[.,;]+$/, "");
}
