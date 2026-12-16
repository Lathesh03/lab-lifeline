import type { Topic } from "@/lib/types";
import { extractErrorFacts, type ErrorFacts } from "@/lib/hints/facts";

export type HintLadder = {
  category: string;
  explanation: string;
  hints: [string, string, string];
};

export function buildLadder(text: string, topic: Topic | null): HintLadder {
  const facts = extractErrorFacts(text);
  switch (facts.kind) {
    case "ssh-timeout":
      return connectionLadder(text, facts);
    case "docker-daemon":
      return dockerLadder(facts);
    case "port-in-use":
      return portLadder(facts);
    case "image-pull":
      return imageLadder(facts);
    case "iam":
      return iamLadder(facts);
    case "s3":
      return s3Ladder(facts);
    case "linux-permission":
      return permissionLadder(facts);
    case "missing-path":
      return missingLadder(facts);
    default:
      if (facts.action || facts.operation) return iamLadder(facts);
      return genericLadder(topic, facts);
  }
}

function connectionLadder(text: string, facts: ErrorFacts): HintLadder {
  const host = facts.host ?? "the host in the message";
  const port = facts.port ?? "the port in the message";
  const ssh = /\bssh\b|port\s+22\b/i.test(text);
  return {
    category: ssh ? "SSH timed out" : "Connection timed out",
    explanation: ssh
      ? "The connection timed out, so the host never answered. That is different from a rejected key or password."
      : "The connection timed out, so the host never answered. That happens before the application handles the request.",
    hints: [
      ssh
        ? "A timeout means the machine never answered. Start with the path traffic takes to the instance, not the SSH key or the username."
        : "A timeout means the machine never answered. Start with the path traffic takes to the instance, not the application log.",
      `The attempt was to ${host} on TCP port ${port}. Find the security group on that instance and the rule for that port.`,
      `On the EC2 Security tab, add an inbound rule for TCP ${port} from your current IP. Change only that rule. ${
        ssh ? "The SSH key is not this fix, and the port does not need to be open to every address." : "The port does not need to be open to every address."
      }`,
    ],
  };
}

function dockerLadder(facts: ErrorFacts): HintLadder {
  const socket = facts.socket ?? "the Docker socket named in the message";
  return {
    category: "Docker daemon not running",
    explanation: "The Docker client could not reach the service that actually runs containers.",
    hints: [
      "The client could not reach the Docker service. Is that service running on this machine?",
      `The socket in the message is ${socket}. See whether the service is up, and whether your user may use that socket.`,
      "Change only that cause: start the service if it is stopped, or grant your user access to the socket if the service is already up.",
    ],
  };
}

function portLadder(facts: ErrorFacts): HintLadder {
  const port = facts.port ?? "the port in the message";
  return {
    category: "Port already in use",
    explanation: "A program on this machine is already listening on the port the lab tried to use.",
    hints: [
      "Something else is already listening on the port this lab tried to publish. Find that conflict before you change the app.",
      `The port in the message is ${port}. See which process holds it.`,
      `Change only that mapping: free port ${port}, or publish the container on a different host port.`,
    ],
  };
}

function imageLadder(facts: ErrorFacts): HintLadder {
  const image = facts.image ?? "the image named in the message";
  return {
    category: "Image pull denied",
    explanation: "The registry refused the pull. The image name may be wrong, or this account is not signed in.",
    hints: [
      "The registry refused the pull. The image name or the sign-in is the area to check.",
      `The image named in the message is ${image}. Compare it with the name on the lab page.`,
      "Change only that: the image name if it disagrees with the lab page, or the registry sign-in if the name is already right.",
    ],
  };
}

function iamLadder(facts: ErrorFacts): HintLadder {
  const action = facts.action ?? facts.operation ?? "the action named in the error";
  const resource = facts.resource ?? "the resource named in the error";
  const who = facts.principal ?? "the identity that signed the call";
  return {
    category: "IAM permission denied",
    explanation: "AWS refused this call because the identity in use is not allowed to do that action.",
    hints: [
      "This is an IAM permission denial. Look at the policy attached to the identity that made the call, not at a different AWS service.",
      `The refused call is ${action} on ${resource}, made by ${who}. Find that action and that resource in the policy on that identity.`,
      `In the IAM console, open ${who} and the policy on it. The statement to add allows only ${action} on ${resource}. Change only that permission. A broader allow is not the fix.`,
    ],
  };
}

function s3Ladder(facts: ErrorFacts): HintLadder {
  const action = facts.action ?? "the S3 action in the error";
  const resource = facts.resource ?? "the bucket or object named in the error";
  const who = facts.principal ?? "the identity that signed the call";
  return {
    category: "S3 access denied",
    explanation: "S3 refused this call. Either the identity policy or the bucket policy can be the reason.",
    hints: [
      "S3 refused this call. Look at the identity that signed it and at the bucket policy, not at a different service.",
      `The refused call is ${action} on ${resource}, made by ${who}. Find that action on that resource in both policies.`,
      `The statement to add allows only ${action} on ${resource} for ${who}. Change only that permission. A deny in the bucket policy still blocks the call even when the identity policy allows it.`,
    ],
  };
}

function permissionLadder(facts: ErrorFacts): HintLadder {
  const file = facts.path ?? "the file named in the message";
  return {
    category: "Linux file permissions",
    explanation: "The operating system refused this because the current user is not allowed to use that file.",
    hints: [
      "The shell refused to use a file. Look at the permission on that file for the user you are, not at a different command.",
      `The file is ${file}. See whether the refusal is for execute, read, or write, and who owns the file.`,
      `Change only that permission on ${file}: the execute bit if the script will not start, or the read or write bit the message names.`,
    ],
  };
}

function missingLadder(facts: ErrorFacts): HintLadder {
  const file = facts.path ?? "the path named in the message";
  return {
    category: "Missing file or directory",
    explanation: "The shell looked for that path and did not find it from the current directory.",
    hints: [
      "The shell could not find a path from the directory you are in. Check the working directory and the lab folder.",
      `The missing path is ${file}. List the directory you are in and compare it with that path.`,
      "Point the command at the path you can see, or change into the directory that contains it. Change one of those, not the other arguments.",
    ],
  };
}

function genericLadder(topic: Topic | null, facts: ErrorFacts): HintLadder {
  if (topic === "linux") {
    return {
      category: "Linux lab error",
      explanation: "The shell stopped on this command. The first path or command in the message is the place to look.",
      hints: [
        "The shell stopped on this command. The first error line is the area to read.",
        "Name the command and the path from that line, and check whether that path exists from your current directory.",
        "Point the command at a path you can list, or change into the directory the lab named. Change one of those.",
      ],
    };
  }
  if (topic === "docker") {
    return {
      category: "Docker lab error",
      explanation: "Docker stopped this step. The image, the port, or the service is the usual cause.",
      hints: [
        "Docker stopped this step. The message is about the service, an image, or a port.",
        "Compare the image name or the port in the message with the lab instructions.",
        "Change only that piece: the service, the image name, or the port. Leave the rest of the command as the lab wrote it.",
      ],
    };
  }
  if (topic === "aws" || facts.code) {
    const focus = facts.code
      ? `Stay with error code ${facts.code} and with the resource or identity the message names.`
      : "Stay with the resource or identity the message names, and with the code in the first line.";
    return {
      category: "AWS lab error",
      explanation: "This is an AWS error. The service name and the error code say what was refused.",
      hints: [
        "This is an AWS error. Start from the service name and the error code in the first line.",
        focus,
        "Change only that setting on the resource or identity the message names. Do not switch services.",
      ],
    };
  }
  return {
    category: "Lab error",
    explanation: "This output says a command failed. The first error line is the part that matters.",
    hints: [
      "Read the first line that says error or denied. That line is the area to work from.",
      "Pick the file, service, or permission named in that line and find it in the lab instructions.",
      "Change only that named piece. Do not add a new command from somewhere else.",
    ],
  };
}
