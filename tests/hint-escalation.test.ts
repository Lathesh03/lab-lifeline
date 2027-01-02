import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demoUser } from "@/lib/demo-users";
import { requestHint } from "@/lib/hint-service";
import { extractErrorFacts } from "@/lib/hints/facts";
import { buildLadder } from "@/lib/hints/ladder";
import { MockHintProvider } from "@/lib/hints/mock";
import { HINT_INSTRUCTIONS, buildHintPrompt, generateTieredHint } from "@/lib/hints/prompt";
import { hintsTooSimilar, looksLikeFullAnswer, reviewHint } from "@/lib/hints/review";
import { MemoryStore } from "@/lib/memory-store";
import { SAMPLE_ERRORS } from "@/lib/sample-errors";
import type { Topic } from "@/lib/types";

const FORBIDDEN = /chmod\s+777|AdministratorAccess|systemctl start docker|attach-user-policy|AmazonEC2FullAccess/i;

const S3_ERROR = [
  "An error occurred (AccessDenied) when calling the PutObject operation:",
  "User: arn:aws:iam::123456789012:user/dev-deploy-bot is not authorized to perform: s3:PutObject",
  'on resource: "arn:aws:s3:::prod-app-assets-9f3a/config/settings.json"',
  "because no identity-based policy allows the s3:PutObject action",
].join(" ");

const S3_SHORT =
  "IAM user dev-deploy-bot is not authorized to perform s3:PutObject on arn:aws:s3:::prod-app-assets-9f3a/config/settings.json";

const SSH_ERROR = "ssh: connect to host 54.210.18.22 port 22: Connection timed out";

const PARAPHRASE = [
  "Check the IAM policy attached to dev-deploy-bot.",
  "Check the IAM policy attached to the dev-deploy-bot user.",
];

async function mockLevels(text: string, topic: Topic | null): Promise<string[]> {
  const store = new MemoryStore([]);
  const user = demoUser("learner");
  const hints: string[] = [];
  let reportId: string | undefined;
  for (let level = 1; level <= 3; level += 1) {
    const result = await requestHint({
      user,
      store,
      provider: new MockHintProvider(),
      now: new Date(Date.parse("2026-12-16T19:27:00.000Z") + level * 1000),
      body: reportId ? { reportId } : { text, topic },
    });
    reportId = result.report.id;
    hints.push(result.report.hints.at(-1)?.hintText ?? "");
  }
  return hints;
}

function expectDistinct(hints: string[]) {
  expect(new Set(hints).size).toBe(3);
  for (const hint of hints) {
    expect(hint).not.toMatch(FORBIDDEN);
    expect(looksLikeFullAnswer(hint)).toBe(false);
  }
}

describe("mock hints escalate from the error", () => {
  it("names the S3 action and resource, then the statement shape", async () => {
    const hints = await mockLevels(S3_ERROR, "aws");
    expectDistinct(hints);
    expect(hints[0]).not.toContain("s3:PutObject");
    expect(hints[0]).not.toContain("dev-deploy-bot");
    expect(
      reviewHint("Check the IAM policy attached to dev-deploy-bot.", { level: 1, priorHints: [] }, extractErrorFacts(S3_ERROR)),
    ).toBe("ungrounded");
    expect(hints[1]).toContain("s3:PutObject");
    expect(hints[1]).toContain("arn:aws:s3:::prod-app-assets-9f3a/config/settings.json");
    expect(hints[1]).toContain("dev-deploy-bot");
    expect(hints[2]).toContain("statement");
    expect(hints[2]).toContain("s3:PutObject");
    expect(hints[2]).not.toMatch(/"Effect"\s*:/);
  });

  it("reads the shorter IAM wording the same way", async () => {
    const hints = await mockLevels(S3_SHORT, "aws");
    expectDistinct(hints);
    expect(hints[1]).toContain("s3:PutObject");
    expect(hints[1]).toContain("dev-deploy-bot");
    expect(hints[2]).toMatch(/statement/i);
  });

  it("points an SSH timeout at the security group, then the inbound rule", async () => {
    const hints = await mockLevels(SSH_ERROR, "aws");
    expectDistinct(hints);
    expect(hints[0]).not.toContain("54.210.18.22");
    expect(hints[0]).not.toMatch(/\b22\b/);
    expect(hints[1]).toContain("54.210.18.22");
    expect(hints[1]).toContain("22");
    expect(hints[1]).toMatch(/security group/i);
    expect(hints[2]).toMatch(/inbound/i);
    expect(hints[2]).toMatch(/security tab/i);
    expect(hints[2]).toMatch(/from your current/i);
    expect(hints[2]).not.toMatch(/authorize-security-group-ingress/);
  });

  it("escalates every sample button", async () => {
    for (const sample of SAMPLE_ERRORS) {
      const hints = await mockLevels(sample.text, sample.topic);
      expectDistinct(hints);
      const facts = extractErrorFacts(sample.text);
      expect(reviewHint(hints[1]!, { level: 2, priorHints: [hints[0]!] }, facts)).toBeNull();
      expect(reviewHint(hints[2]!, { level: 3, priorHints: hints.slice(0, 2) }, facts)).toBeNull();
    }
  });
});

describe("prompt and review", () => {
  it("treats the production paraphrase as the same hint", () => {
    expect(hintsTooSimilar(PARAPHRASE[0]!, PARAPHRASE[1]!)).toBe(true);
    const facts = extractErrorFacts(S3_ERROR);
    expect(
      reviewHint(PARAPHRASE[1]!, { level: 2, priorHints: [PARAPHRASE[0]!] }, facts),
    ).not.toBeNull();
    const ladder = buildLadder(S3_ERROR, "aws");
    expect(reviewHint(ladder.hints[1], { level: 2, priorHints: [PARAPHRASE[0]!] }, facts)).toBeNull();
    expect(reviewHint(ladder.hints[2], { level: 3, priorHints: [PARAPHRASE[0]!, ladder.hints[1]] }, facts)).toBeNull();
  });

  it("rejects a vague SSH timeout hint that never names the port", () => {
    const facts = extractErrorFacts(SSH_ERROR);
    const problem = reviewHint(
      "Check the network connection and ensure the host is reachable",
      { level: 2, priorHints: ["Start with the path traffic takes to the instance."] },
      facts,
    );
    expect(problem).toBe("ungrounded");
    const ladder = buildLadder(SSH_ERROR, "aws");
    expect(reviewHint(ladder.hints[1], { level: 2, priorHints: [ladder.hints[0]] }, facts)).toBeNull();
  });

  it("puts the level contract, the earlier hint, and the error facts in the prompt", () => {
    const facts = extractErrorFacts(S3_ERROR);
    const built = buildHintPrompt(
      {
        scrubbedText: S3_ERROR,
        topic: "aws",
        level: 2,
        priorHints: [PARAPHRASE[0]!],
      },
      facts,
    );
    expect(built.instructions).toBe(HINT_INSTRUCTIONS);
    expect(built.instructions).toMatch(/Level 1/);
    expect(built.instructions).toMatch(/Level 2/);
    expect(built.instructions).toMatch(/Level 3/);
    expect(built.instructions).toMatch(/Never paraphrase/);
    expect(built.instructions).toMatch(/port 22/);
    expect(built.instructions).not.toMatch(/nova-micro|amazon\.nova/);
    expect(built.prompt).toContain("Write hint level 2 only.");
    expect(built.prompt).toContain(PARAPHRASE[0]!);
    expect(built.prompt).toContain("s3:PutObject");
    expect(built.prompt).toContain("arn:aws:s3:::prod-app-assets-9f3a/config/settings.json");
    expect(built.prompt).toContain("dev-deploy-bot");
    expect(built.prompt).not.toContain("AKIA");
  });

  it("keeps a good draft, retries a paraphrase once, then uses the ladder", async () => {
    const request = {
      scrubbedText: S3_ERROR,
      topic: "aws" as const,
      level: 2 as const,
      priorHints: [PARAPHRASE[0]!],
    };
    const good = JSON.stringify({
      explanation: "The identity is missing permission for one S3 action.",
      hint: "The refused action is s3:PutObject on arn:aws:s3:::prod-app-assets-9f3a/config/settings.json, signed by dev-deploy-bot.",
      category: "IAM permission denied",
    });

    let calls = 0;
    const kept = await generateTieredHint(request, async () => {
      calls += 1;
      return good;
    });
    expect(calls).toBe(1);
    expect(kept.hint).toContain("s3:PutObject");

    calls = 0;
    const retried = await generateTieredHint(request, async () => {
      calls += 1;
      if (calls === 1) {
        return JSON.stringify({
          explanation: "IAM blocked the call.",
          hint: PARAPHRASE[1],
          category: "IAM permission denied",
        });
      }
      return good;
    });
    expect(calls).toBe(2);
    expect(retried.hint).toContain("s3:PutObject");
    expect(retried.hint).not.toBe(PARAPHRASE[1]);

    calls = 0;
    const grounded = await generateTieredHint(request, async () => {
      calls += 1;
      return JSON.stringify({
        explanation: "IAM blocked the call.",
        hint: PARAPHRASE[1],
        category: "IAM permission denied",
      });
    });
    expect(calls).toBe(2);
    expect(grounded.hint).toContain("s3:PutObject");
    expect(grounded.hint).toContain("dev-deploy-bot");
    expect(grounded.hint).not.toBe(PARAPHRASE[1]);
    expect(looksLikeFullAnswer(grounded.hint)).toBe(false);
  });

  it("does not keep a pasteable policy", async () => {
    const policy = JSON.stringify({
      explanation: "Attach this and the call will work.",
      hint: '{ "Effect": "Allow", "Action": "s3:*", "Resource": "*" }',
      category: "IAM permission denied",
    });
    const result = await generateTieredHint(
      { scrubbedText: S3_ERROR, topic: "aws", level: 3, priorHints: [PARAPHRASE[0]!, "Find s3:PutObject on that object ARN."] },
      async () => policy,
    );
    expect(result.hint).not.toMatch(/"Effect"\s*:/);
    expect(result.hint).toMatch(/statement/i);
    expect(looksLikeFullAnswer(result.hint)).toBe(false);
  });

  it("drops an explanation that pastes a policy", async () => {
    const pasted = JSON.stringify({
      explanation: 'Use { "Effect": "Allow", "Action": "s3:*", "Resource": "*" }',
      hint: "This is an IAM permission denial. Look at the policy on the identity that made the call.",
      category: "IAM permission denied",
    });
    const result = await generateTieredHint(
      { scrubbedText: S3_ERROR, topic: "aws", level: 1, priorHints: [] },
      async () => pasted,
    );
    expect(result.explanation).not.toMatch(/"Effect"\s*:/);
    expect(result.hint).not.toMatch(/"Effect"\s*:/);
    expect(looksLikeFullAnswer(result.explanation)).toBe(false);
  });

  it("steers an explicit deny on an assumed role, and names a later KMS failure", async () => {
    const chained = [
      "botocore.exceptions.ClientError: An error occurred (AccessDeniedException) when calling the StartExecution operation:",
      "User: arn:aws:sts::111122223333:assumed-role/eks-worker-node-prod-role/botocore-session-123 is not authorized to perform: states:StartExecution",
      "on resource: arn:aws:states:us-east-1:111122223333:stateMachine:prod-checkout",
      "with an explicit deny in a service control policy or resource-based policy",
      "",
      "During handling of the above exception, another exception occurred:",
      "",
      "botocore.errorfactory.KMSAccessDeniedException: An error occurred (KMSAccessDeniedException) when calling the GenerateDataKey operation:",
      "The ciphertext refers to a customer master key that does not exist in this region or you are not allowed to access it.",
      "Key ARN: arn:aws:kms:us-east-1:111122223333:key/mrk-0123456789abcdef",
    ].join("\n");
    const facts = extractErrorFacts(chained);
    expect(facts.principal).toBe("eks-worker-node-prod-role");
    expect(facts.principalKind).toBe("assumed-role");
    expect(facts.denyKind).toBe("explicit");
    expect(facts.denySources).toEqual(expect.arrayContaining(["scp", "resource"]));
    expect(facts.action).toBe("states:StartExecution");
    expect(facts.laterFailure?.name).toBe("KMSAccessDeniedException");
    expect(facts.laterFailure?.action).toBe("kms:GenerateDataKey");

    const hints = await mockLevels(chained, "aws");
    expectDistinct(hints);
    expect(hints[0]).toMatch(/explicit deny/i);
    expect(hints[0]).toMatch(/KMSAccessDeniedException/);
    expect(hints[0]).not.toMatch(/check the iam policy/i);
    expect(hints[1]).toContain("states:StartExecution");
    expect(hints[1]).toContain("eks-worker-node-prod-role");
    expect(hints[1]).toMatch(/service control policy/i);
    expect(hints[1]).toMatch(/resource-based policy/i);
    expect(hints[1]).toMatch(/not a user/i);
    expect(hints[1]).toMatch(/kms:GenerateDataKey/);
    expect(hints[2]).toMatch(/Organizations/i);
    expect(hints[2]).toMatch(/an admin/i);
    expect(hints[2]).toContain("arn:aws:kms:us-east-1:111122223333:key/mrk-0123456789abcdef");
    expect(hints[2]).not.toMatch(/allows only/i);
    expect(
      reviewHint("Check the IAM policy attached to eks-worker-node-prod-role.", { level: 1, priorHints: [] }, facts),
    ).toBe("wrong-cause");

    const ignored = JSON.stringify({
      explanation: "An explicit deny blocked the first call.",
      hint: "This is an explicit deny, not a missing Allow. Adding a permission on the caller will not override it.",
      category: "Explicit deny",
    });
    const replaced = await generateTieredHint(
      { scrubbedText: chained, topic: "aws", level: 1, priorHints: [] },
      async () => ignored,
    );
    expect(replaced.hint).toMatch(/KMSAccessDeniedException/);
    expect(buildHintPrompt({ scrubbedText: chained, topic: "aws", level: 2, priorHints: [] }, facts).prompt).toContain(
      "later failure",
    );
  });

  it("coaches an SELinux denial instead of the first path's file mode", async () => {
    const log = [
      "2026-12-25T14:28:03.412Z systemd[1]: Starting custom-worker.service - High-Throughput Queue Worker...",
      "2026-12-25T14:28:03.419Z (worker-bin)[4821]: custom-worker.service: Failed to attach to cgroup /sys/fs/cgroup/system.slice/custom-worker.service: No such file or directory",
      "2026-12-25T14:28:03.421Z systemd[1]: custom-worker.service: Main process exited, code=exited, status=219/CGROUP",
      "2026-12-25T14:28:03.425Z audit[4821]: AVC avc: denied { write } for pid=4821 comm=\"(worker-bin)\" name=\"cgroup.procs\" dev=\"cgroup2\" ino=104857 scontext=system_u:system_r:init_t:s0 tcontext=system_u:object_r:cgroup_t:s0 tclass=file permissive=0",
      "2026-12-25T14:28:03.431Z kernel: overlayfs: upperdir is in-use as upperdir/workdir of another mount, accessing files from both mounts will result in undefined behavior.",
      "2026-12-25T14:28:03.434Z (worker-bin)[4821]: custom-worker.service: Failed at step EXEC spawning /opt/worker/bin/worker-bin: Permission denied",
    ].join("\n");
    const facts = extractErrorFacts(log);
    expect(facts.kind).toBe("selinux");
    expect(facts.selinuxPermission).toBe("write");
    expect(facts.selinuxName).toBe("cgroup.procs");
    expect(facts.path).toBe("/sys/fs/cgroup/system.slice/custom-worker.service");
    expect(facts.laterFailure?.resource).toBe("/opt/worker/bin/worker-bin");

    const hints = await mockLevels(log, "linux");
    expectDistinct(hints);
    expect(hints[0]).toMatch(/SELinux/i);
    expect(hints[0]).toMatch(/later failure/i);
    expect(hints[1]).toContain("cgroup.procs");
    expect(hints[1]).toContain("write");
    expect(hints[1]).toContain("/sys/fs/cgroup/system.slice/custom-worker.service");
    expect(hints[1]).not.toMatch(/who owns the file/i);
    expect(hints[2]).toMatch(/an admin/i);
    expect(hints[2]).toContain("/opt/worker/bin/worker-bin");
    expect(hints[2]).not.toMatch(/setenforce|chcon|semanage/i);

    const vague = JSON.stringify({
      explanation: "The error indicates a problem with the cgroup file system.",
      hint: "Check the cgroup configuration.",
      category: "cgroup",
    });
    const replaced = await generateTieredHint(
      { scrubbedText: log, topic: "linux", level: 1, priorHints: [] },
      async () => vague,
    );
    expect(replaced.hint).toMatch(/SELinux/i);
    expect(replaced.category).toBe("SELinux denial");
  });

  it("uses the path on the Permission denied line", async () => {
    const hints = await mockLevels("ls /tmp/other\nbash: ./deploy.sh: Permission denied", "linux");
    expect(hints[1]).toContain("./deploy.sh");
    expect(hints[1]).not.toContain("/tmp/other");
    expect(hints[2]).toContain("./deploy.sh");
    expect(hints[2]).toMatch(/execute bit/i);
    expect(hints[2]).not.toMatch(/file system/i);
    expect(
      reviewHint(
        "Modify the execute bit for the file ./deploy.sh in the file system.",
        { level: 3, priorHints: hints.slice(0, 2) },
        extractErrorFacts("bash: ./deploy.sh: Permission denied"),
      ),
    ).toBe("no-shape");
  });

  it("mentions a second exception after Caused by", async () => {
    const hints = await mockLevels(
      "java.lang.IllegalStateException: connection failed\nCaused by: java.net.UnknownHostException: db.internal",
      null,
    );
    expect(hints[0]).toMatch(/UnknownHostException/);
    expect(hints[1]).toMatch(/UnknownHostException/);
    expect(hints[2]).toMatch(/UnknownHostException/);
  });

  it("reads the model id from the environment", () => {
    const source = readFileSync("lib/hints/bedrock.ts", "utf8");
    expect(source).toContain("process.env.BEDROCK_MODEL_ID");
    expect(source).toContain("process.env.AI_MODEL_ID");
    expect(source).toContain("generateTieredHint");
    expect(source).not.toMatch(/nova-micro|amazon\.nova|anthropic\./);
  });
});
