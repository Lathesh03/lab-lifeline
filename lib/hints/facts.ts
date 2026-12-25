export type ErrorKind =
  | "ssh-timeout"
  | "docker-daemon"
  | "port-in-use"
  | "image-pull"
  | "iam"
  | "s3"
  | "linux-permission"
  | "missing-path"
  | "selinux"
  | "fallback";

export type PrincipalKind = "user" | "role" | "assumed-role" | null;
export type DenyKind = "explicit" | "implicit" | null;
export type DenySource = "scp" | "resource" | "boundary" | "session" | "identity";

export type LaterFailure = {
  name: string;
  action: string | null;
  resource: string | null;
  note: string | null;
};

export type ErrorFacts = {
  kind: ErrorKind;
  code: string | null;
  action: string | null;
  operation: string | null;
  principal: string | null;
  principalKind: PrincipalKind;
  /** explicit: a Deny, SCP, boundary, session policy, or resource policy. implicit: missing Allow on the caller. */
  denyKind: DenyKind;
  denySources: DenySource[];
  laterFailure: LaterFailure | null;
  resource: string | null;
  host: string | null;
  port: string | null;
  path: string | null;
  image: string | null;
  socket: string | null;
  selinuxPermission: string | null;
  selinuxName: string | null;
  selinuxTarget: string | null;
  selinuxEnforcing: boolean | null;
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
  StartExecution: "states:StartExecution",
};

export function classifyError(text: string): ErrorKind {
  if (isConnectionTimeout(text)) return "ssh-timeout";
  if (/cannot connect to the docker daemon|docker daemon|docker\.sock/i.test(text)) return "docker-daemon";
  if (/port is already allocated|address already in use/i.test(text)) return "port-in-use";
  if (/pull access denied|manifest unknown/i.test(text)) return "image-pull";
  if (/unauthorizedoperation|not authorized to perform|is not authorized/i.test(text)) return "iam";
  if (/accessdenied|access denied/i.test(text)) return "s3";
  if (/avc:\s*denied/i.test(text)) return "selinux";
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
  const principal = principalFrom(text);
  const denySources = denySourcesFrom(text);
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
    principal: principal.name,
    principalKind: principal.kind,
    denyKind: denyKindFrom(text, denySources),
    denySources,
    laterFailure: laterFailureFrom(text),
    resource: resourceFrom(text),
    host,
    port,
    path: pathFor(text, kind),
    selinuxPermission: text.match(/avc:\s*denied\s*\{\s*([^}]+)\}/i)?.[1]?.trim() ?? null,
    selinuxName: text.match(/\bname="([^"]+)"/i)?.[1] ?? null,
    selinuxTarget: text.match(/\btcontext=\S+:(\S+):s\d/i)?.[1] ?? null,
    selinuxEnforcing: /permissive=0/i.test(text) ? true : /permissive=1/i.test(text) ? false : null,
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
  if (facts.selinuxName) tokens.push(facts.selinuxName);
  return tokens;
}

function pathFor(text: string, kind: ErrorKind): string | null {
  if (kind === "linux-permission") return pathOnLine(text, /permission denied/i) ?? firstPath(text);
  if (kind === "missing-path") return pathOnLine(text, /no such file/i) ?? firstPath(text);
  if (kind === "selinux") return pathOnLine(text, /no such file|cgroup/i) ?? firstPath(text);
  return null;
}

function pathOnLine(text: string, pattern: RegExp): string | null {
  const line = text.split(/\n/).find((item) => pattern.test(item));
  return line ? firstPath(line) : null;
}

function firstPath(text: string): string | null {
  return text.match(/(\.\/[^\s:'"]+|~\/[^\s:'"]+|\/(?!var\/run\/docker\.sock)[^\s:'"]+)/)?.[1] ?? null;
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

function principalFrom(text: string): { name: string | null; kind: PrincipalKind } {
  const assumed = text.match(/assumed-role\/([A-Za-z0-9+=,.@_-]+)/i);
  if (assumed?.[1]) return { name: assumed[1], kind: "assumed-role" };
  const iam = text.match(/arn:aws:iam::\d{12}:(user|role)\/([A-Za-z0-9+=,.@_-]+)/);
  if (iam?.[2]) return { name: iam[2], kind: iam[1] === "user" ? "user" : "role" };
  const named = text.match(/\bIAM\s+(user|role)\s+([A-Za-z0-9+=,.@_-]{2,})/i);
  if (named?.[2] && !/^arn$/i.test(named[2])) {
    return { name: named[2], kind: named[1]?.toLowerCase() === "user" ? "user" : "role" };
  }
  return { name: null, kind: null };
}

function denySourcesFrom(text: string): DenySource[] {
  const sources: DenySource[] = [];
  if (/service control policy|\bscp\b/i.test(text)) sources.push("scp");
  if (/resource-based policy|resource policy|bucket policy/i.test(text)) sources.push("resource");
  if (/permissions boundary|permission boundary/i.test(text)) sources.push("boundary");
  if (/session policy/i.test(text)) sources.push("session");
  if (/identity-based policy/i.test(text) && /explicit deny|explicitly denied/i.test(text)) sources.push("identity");
  return sources;
}

const CHAIN_SPLIT =
  /(?:During handling of the above exception, another exception occurred:?|The above exception was the direct cause of the following exception:?|(?:^|\n)\s*Caused by:)/i;

function laterFailureFrom(text: string): LaterFailure | null {
  const parts = text.split(CHAIN_SPLIT);
  let tail = parts.length >= 2 ? parts.slice(1).join("\n") : "";
  if (!tail.trim()) {
    const codes = [...text.matchAll(/An error occurred \(([A-Za-z][A-Za-z0-9]+)\)/g)];
    const second = codes[1];
    if (!second || second.index == null) return laterLogFailure(text);
    tail = text.slice(second.index);
  }
  const occurred = [...tail.matchAll(/An error occurred \(([A-Za-z][A-Za-z0-9]+)\)/g)];
  const named = [...tail.matchAll(/\b([A-Za-z][A-Za-z0-9_.]+(?:Exception|Error))\b/g)].map(
    (match) => match[1]?.split(".").pop() ?? "",
  );
  const name = occurred.at(-1)?.[1] ?? named.filter(Boolean).at(-1) ?? null;
  if (!name) return null;
  const prefixed = tail.match(/\b([a-z0-9]+):([A-Z][A-Za-z0-9]+)\b/);
  const operation = tail.match(/calling the ([A-Za-z][A-Za-z0-9]+) operation/i)?.[1] ?? null;
  let action = prefixed ? `${prefixed[1]}:${prefixed[2]}` : operation;
  if (action && !action.includes(":") && /kms/i.test(name)) action = `kms:${action}`;
  const resource =
    tail.match(/arn:aws:kms:[^\s"',]+/i)?.[0]?.replace(/[.,;]+$/, "") ??
    [...tail.matchAll(/arn:aws:[a-z0-9-]+:[^\s"',]+/gi)]
      .map((match) => match[0].replace(/[.,;]+$/, ""))
      .find((arn) => !/:iam:|:user\/|:role\/|assumed-role/i.test(arn)) ??
    null;
  const note = /does(?:n't| not) exist(?:, does not exist)? in this region|isn'?t allowed|not allowed/i.test(tail)
    ? "the key may be missing in this region, or this caller is not allowed to use it"
    : null;
  return { name, action, resource, note };
}

function laterLogFailure(text: string): LaterFailure | null {
  if (!/avc:\s*denied/i.test(text)) return null;
  const line = text.split(/\n/).filter((item) => /permission denied/i.test(item)).at(-1);
  if (!line) return null;
  return {
    name: "Permission denied",
    action: null,
    resource: firstPath(line),
    note: "the service also failed while starting that program",
  };
}

function denyKindFrom(text: string, sources: DenySource[]): DenyKind {
  const external = sources.some((source) => source !== "identity");
  if (/explicit deny|explicitly denied/i.test(text)) return "explicit";
  if (external && /because no|denied by|with an explicit/i.test(text)) return "explicit";
  if (/not authorized|unauthorizedoperation|accessdenied|access denied|is not authorized/i.test(text)) return "implicit";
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
