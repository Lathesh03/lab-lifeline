import type { ErrorReport, HintLevel } from "@/lib/types";

const END = Date.parse("2026-12-08T15:00:00.000Z");

function minutesBefore(minutes: number): string {
  return new Date(END - minutes * 60_000).toISOString();
}

const END_ISO = new Date(END).toISOString();

type SeedInput = {
  id: string;
  userId: string;
  learnerLabel: string;
  rawTextScrubbed: string;
  topic: ErrorReport["topic"];
  category: string;
  explanation: string;
  hintLevelReached: HintLevel;
  resolved: boolean;
  durationMinutes: number | null;
  hints: string[];
};

function toReport(input: SeedInput): ErrorReport {
  const createdAt = minutesBefore(input.durationMinutes ?? 40);
  const hints = input.hints.slice(0, input.hintLevelReached).map((hintText, index) => ({
    level: (index + 1) as HintLevel,
    hintText,
    createdAt,
  }));
  return {
    id: input.id,
    userId: input.userId,
    learnerLabel: input.learnerLabel,
    rawTextScrubbed: input.rawTextScrubbed,
    topic: input.topic,
    category: input.category,
    explanation: input.explanation,
    hintLevelReached: input.hintLevelReached,
    resolved: input.resolved,
    isSample: true,
    createdAt,
    resolvedAt: input.resolved ? END_ISO : null,
    hints,
  };
}

const IAM_HINTS = [
  "Which identity made this call, and which action name is written in the message?",
  "Compare that action with the policies on that user or role. Look for a missing allow and for an explicit deny.",
  "The action in a RunInstances error is ec2:RunInstances. Read the policy on this identity and see whether that action is allowed. The IAM policy simulator can show the decision before you change a policy.",
];

const LINUX_HINTS = [
  "The shell refused to run a file. Which file is named, and is this an execute refusal?",
  "Check the owner and mode of that file. Does the user in your prompt own it?",
  "For a script, the execute bit is what the kernel checks. Look at that file's mode and the user you are, then change only that file.",
];

const DOCKER_HINTS = [
  "The client could not reach the Docker service. Is that service running on this machine?",
  "Check whether your user is allowed to use the Docker socket, and whether the service is started.",
  "Look at the service status and the permissions on the socket. Decide whether the service is stopped or your user is not allowed to talk to it before you change anything.",
];

/**
 * Made-up lab errors for the instructor dashboard.
 * Nine resolved durations: 3, 4, 6, 8, 9, 11, 14, 18, 22 minutes. Median is 9 minutes.
 * 8 of 12 reports are resolved at hint 1 or 2 (66.7%).
 */
export function sampleReports(): ErrorReport[] {
  return [
    toReport({
      id: "sample-1",
      userId: "sample-a",
      learnerLabel: "Sample learner A",
      rawTextScrubbed:
        "An error occurred (UnauthorizedOperation) when calling the RunInstances operation: You are not authorized to perform this operation.",
      topic: "aws",
      category: "IAM permission denied",
      explanation: "AWS refused this call because the identity in use is not allowed to start an instance.",
      hintLevelReached: 1,
      resolved: true,
      durationMinutes: 6,
      hints: IAM_HINTS,
    }),
    toReport({
      id: "sample-2",
      userId: "sample-b",
      learnerLabel: "Sample learner B",
      rawTextScrubbed:
        "An error occurred (UnauthorizedOperation) when calling the RunInstances operation: You are not authorized to perform this operation. Encoded authorization failure message.",
      topic: "aws",
      category: "IAM permission denied",
      explanation: "AWS refused this call because the identity in use is not allowed to start an instance.",
      hintLevelReached: 2,
      resolved: true,
      durationMinutes: 14,
      hints: IAM_HINTS,
    }),
    toReport({
      id: "sample-3",
      userId: "sample-a",
      learnerLabel: "Sample learner A",
      rawTextScrubbed: "AccessDenied: User is not authorized to perform iam:PassRole on resource.",
      topic: "aws",
      category: "IAM permission denied",
      explanation: "AWS blocked the call because this identity may not pass a role to the service.",
      hintLevelReached: 1,
      resolved: false,
      durationMinutes: null,
      hints: IAM_HINTS,
    }),
    toReport({
      id: "sample-4",
      userId: "sample-c",
      learnerLabel: "Sample learner C",
      rawTextScrubbed: "bash: ./setup.sh: Permission denied",
      topic: "linux",
      category: "Linux file permissions",
      explanation: "The shell found the script and refused to run it because of the file mode.",
      hintLevelReached: 1,
      resolved: true,
      durationMinutes: 4,
      hints: LINUX_HINTS,
    }),
    toReport({
      id: "sample-5",
      userId: "demo-learner",
      learnerLabel: "Demo learner",
      rawTextScrubbed: "bash: ./deploy.sh: Permission denied",
      topic: "linux",
      category: "Linux file permissions",
      explanation: "The shell found the script and refused to run it because of the file mode.",
      hintLevelReached: 2,
      resolved: true,
      durationMinutes: 11,
      hints: LINUX_HINTS,
    }),
    toReport({
      id: "sample-6",
      userId: "sample-b",
      learnerLabel: "Sample learner B",
      rawTextScrubbed:
        "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?",
      topic: "docker",
      category: "Docker daemon not running",
      explanation: "The Docker client could not reach the service that actually runs containers.",
      hintLevelReached: 3,
      resolved: true,
      durationMinutes: 22,
      hints: DOCKER_HINTS,
    }),
    toReport({
      id: "sample-7",
      userId: "sample-c",
      learnerLabel: "Sample learner C",
      rawTextScrubbed: "permission denied while trying to connect to the Docker daemon socket",
      topic: "docker",
      category: "Docker daemon not running",
      explanation: "The Docker client could not use the socket the service listens on.",
      hintLevelReached: 2,
      resolved: false,
      durationMinutes: null,
      hints: DOCKER_HINTS,
    }),
    toReport({
      id: "sample-8",
      userId: "sample-a",
      learnerLabel: "Sample learner A",
      rawTextScrubbed: "upload failed: An error occurred (AccessDenied) when calling the PutObject operation: Access Denied",
      topic: "aws",
      category: "S3 access denied",
      explanation: "S3 refused the upload because this identity is not allowed to put that object.",
      hintLevelReached: 1,
      resolved: true,
      durationMinutes: 9,
      hints: [
        "Which bucket and key are in the command, and which identity is signing it?",
        "Read the bucket policy and the identity policy. Either one can deny a put.",
        "Check s3:PutObject for that bucket. A deny in the bucket policy wins over an allow on the user.",
      ],
    }),
    toReport({
      id: "sample-9",
      userId: "demo-learner",
      learnerLabel: "Demo learner",
      rawTextScrubbed: "Error response from daemon: driver failed programming external connectivity: Bind for 0.0.0.0:8080 failed: port is already allocated",
      topic: "docker",
      category: "Port already in use",
      explanation: "Docker could not publish port 8080 because another process already has it.",
      hintLevelReached: 2,
      resolved: true,
      durationMinutes: 8,
      hints: [
        "Which port is named, and is something else already listening there?",
        "Find the process that holds that port, or pick a free host port in the lab instructions.",
        "The message names 8080. See what is bound to it, then either stop that program or map the container to a different host port.",
      ],
    }),
    toReport({
      id: "sample-10",
      userId: "sample-d",
      learnerLabel: "Sample learner D",
      rawTextScrubbed: "bash: ./scripts/bootstrap.sh: No such file or directory",
      topic: "linux",
      category: "Missing file or directory",
      explanation: "The shell looked for that path and did not find it from the current directory.",
      hintLevelReached: 1,
      resolved: true,
      durationMinutes: 3,
      hints: [
        "Are you in the directory the lab expected? Print the working directory and list the scripts folder.",
        "Compare the path in the command with the files that are actually there.",
        "The path is scripts/bootstrap.sh relative to where you are. Change into the lab folder, or fix the path so it points at the file you can see.",
      ],
    }),
    toReport({
      id: "sample-11",
      userId: "sample-d",
      learnerLabel: "Sample learner D",
      rawTextScrubbed: "Error response from daemon: pull access denied for lab/web, repository does not exist or may require 'docker login'",
      topic: "docker",
      category: "Image pull denied",
      explanation: "The registry refused the pull. The image name may be wrong, or this account is not signed in.",
      hintLevelReached: 1,
      resolved: false,
      durationMinutes: null,
      hints: [
        "Read the image name in the message. Is it the name the lab told you to use?",
        "If the name is right, see whether the lab expects you to sign in to a registry first.",
        "A denied pull is either a typo in the image name or missing registry credentials. Confirm the name against the lab page before you change credentials.",
      ],
    }),
    toReport({
      id: "sample-12",
      userId: "sample-b",
      learnerLabel: "Sample learner B",
      rawTextScrubbed: "An error occurred (AccessDenied) when calling the CreateBucket operation: Access Denied",
      topic: "aws",
      category: "IAM permission denied",
      explanation: "AWS refused to create the bucket because this identity is not allowed to.",
      hintLevelReached: 2,
      resolved: true,
      durationMinutes: 18,
      hints: IAM_HINTS,
    }),
  ];
}

/** Sample rows without ids, so a signed-in instructor can insert them on their account. */
export function sampleInserts(): Omit<ErrorReport, "id" | "userId">[] {
  return sampleReports().map((report) => ({
    learnerLabel: report.learnerLabel,
    rawTextScrubbed: report.rawTextScrubbed,
    topic: report.topic,
    category: report.category,
    explanation: report.explanation,
    hintLevelReached: report.hintLevelReached,
    resolved: report.resolved,
    isSample: report.isSample,
    createdAt: report.createdAt,
    resolvedAt: report.resolvedAt,
    hints: report.hints.map((hint) => ({ ...hint })),
  }));
}
