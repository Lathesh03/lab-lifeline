import type { Topic } from "@/lib/types";
import type { HintProvider, HintRequest, HintResult } from "@/lib/hints/types";

type Pattern = {
  test: RegExp;
  category: string;
  explanation: string;
  hints: [string, string, string];
};

const PATTERNS: Pattern[] = [
  {
    test: /cannot connect to the docker daemon|docker daemon|docker\.sock/i,
    category: "Docker daemon not running",
    explanation: "The Docker client could not reach the service that actually runs containers.",
    hints: [
      "The client could not reach the Docker service. Is that service running on this machine?",
      "Check whether your user is allowed to use the Docker socket, and whether the service is started.",
      "Look at the service status and the permissions on the socket. Decide whether the service is stopped or your user is not allowed to talk to it before you change anything.",
    ],
  },
  {
    test: /port is already allocated|address already in use/i,
    category: "Port already in use",
    explanation: "A program on this machine is already listening on the port the lab tried to use.",
    hints: [
      "Which port is named in the message, and is something else already listening there?",
      "Find the process that holds that port, or see whether the lab allows a different host port.",
      "The port in the message is the one to inspect. See what is bound to it, then either free it or map the container to a different host port.",
    ],
  },
  {
    test: /pull access denied|manifest unknown/i,
    category: "Image pull denied",
    explanation: "The registry refused the pull. The image name may be wrong, or this account is not signed in.",
    hints: [
      "Read the image name in the message. Is it the name the lab told you to use?",
      "If the name is right, see whether the lab expects you to sign in to a registry first.",
      "A denied pull is either a typo in the image name or missing registry credentials. Confirm the name against the lab page before you change credentials.",
    ],
  },
  {
    test: /unauthorizedoperation|not authorized to perform|is not authorized/i,
    category: "IAM permission denied",
    explanation: "AWS refused this call because the identity in use is not allowed to do that action.",
    hints: [
      "Which identity made this call, and which action name is written in the message?",
      "Compare that action with the policies on that user or role. Look for a missing allow and for an explicit deny.",
      "Read the action name in the error and find it in the policy attached to this identity. The IAM policy simulator can show the decision before you change a policy.",
    ],
  },
  {
    test: /accessdenied|access denied/i,
    category: "S3 access denied",
    explanation: "AWS refused this call. For S3, either the identity policy or the bucket policy can be the reason.",
    hints: [
      "Which bucket or resource is named, and which identity is signing the call?",
      "Read both the identity policy and the resource policy. A deny in either one blocks the call.",
      "Match the action in the error to a statement on that resource. A deny in a bucket policy wins over an allow on the user.",
    ],
  },
  {
    test: /permission denied/i,
    category: "Linux file permissions",
    explanation: "The operating system refused this because the current user is not allowed to use that file.",
    hints: [
      "The shell refused to use a file. Which file is named, and does the message say execute, read, or write?",
      "Check the owner and mode of that file. Does the user in your prompt own it?",
      "Look at that file's mode and the user you are. Change only the permission the message is complaining about, on that file.",
    ],
  },
  {
    test: /no such file or directory/i,
    category: "Missing file or directory",
    explanation: "The shell looked for that path and did not find it from the current directory.",
    hints: [
      "Are you in the directory the lab expected? Print the working directory and list the folder the command uses.",
      "Compare the path in the command with the files that are actually there.",
      "The path in the message is relative to where you are. Change into the lab folder, or point the command at the file you can see.",
    ],
  },
];

const FALLBACK: Record<Topic | "general", Omit<Pattern, "test">> = {
  aws: {
    category: "AWS lab error",
    explanation: "This is an AWS error. The service name and the error code say what was refused.",
    hints: [
      "What service and error code are in the first line? What were you trying to do when it appeared?",
      "Search the lab page for that error code. Which setting or permission does the lab mention next to it?",
      "Stay with that error code. The fix is a setting on the resource or identity the message names, not a different service.",
    ],
  },
  linux: {
    category: "Linux lab error",
    explanation: "The shell stopped on this command. The first path or command in the message is the place to look.",
    hints: [
      "Which command failed, and what is the first path named after it?",
      "Does that path exist from your current directory, and are you the user the lab told you to be?",
      "Re-read the lab step that produced this command. Change one thing: the directory, the file, or the user, then run it again.",
    ],
  },
  docker: {
    category: "Docker lab error",
    explanation: "Docker stopped this step. The image, the port, or the service is the usual cause.",
    hints: [
      "Is the message about the service, an image name, or a port?",
      "Compare that name or port with the lab instructions before you change the machine.",
      "Fix the one piece the message names: the service, the image, or the port. Leave the rest of the command as the lab wrote it.",
    ],
  },
  general: {
    category: "Lab error",
    explanation: "This output says a command failed. The first error line is the part that matters.",
    hints: [
      "Copy the first line that says error or denied. What command produced it?",
      "Which word in that line names a file, a service, or a permission?",
      "Look that word up in the lab instructions. The next step is about that word, not a new command from somewhere else.",
    ],
  },
};

export class MockHintProvider implements HintProvider {
  readonly name = "mock" as const;

  async generate(request: HintRequest): Promise<HintResult> {
    const match = PATTERNS.find((pattern) => pattern.test.test(request.scrubbedText));
    const chosen = match ?? { ...FALLBACK[request.topic ?? "general"] };
    const index = request.level - 1;
    return {
      explanation: chosen.explanation,
      hint: chosen.hints[index] ?? chosen.hints[2],
      category: chosen.category,
    };
  }
}

export const MOCK_NOTICE =
  "Practice hint from the local mock provider. No call was made to Amazon Bedrock.";
