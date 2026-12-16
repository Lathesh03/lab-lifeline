export const SAMPLE_ERRORS = [
  {
    id: "ec2",
    label: "AWS: not allowed to start an instance",
    topic: "aws" as const,
    text: "An error occurred (UnauthorizedOperation) when calling the RunInstances operation: You are not authorized to perform this operation.",
  },
  {
    id: "bash",
    label: "Linux: script will not run",
    topic: "linux" as const,
    text: "bash: ./deploy.sh: Permission denied",
  },
  {
    id: "docker",
    label: "Docker: daemon is not reachable",
    topic: "docker" as const,
    text: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?",
  },
];
