export const TOPICS = ["aws", "linux", "docker"] as const;
export type Topic = (typeof TOPICS)[number];

export const ROLES = ["learner", "instructor"] as const;
export type Role = (typeof ROLES)[number];

export type HintLevel = 1 | 2 | 3;

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
};

export type HintStep = {
  level: HintLevel;
  hintText: string;
  createdAt: string;
};

export type ErrorReport = {
  id: string;
  userId: string;
  learnerLabel: string;
  rawTextScrubbed: string;
  topic: Topic | null;
  category: string;
  explanation: string;
  hintLevelReached: HintLevel;
  resolved: boolean;
  isSample: boolean;
  createdAt: string;
  resolvedAt: string | null;
  hints: HintStep[];
};

export type CategoryCount = {
  category: string;
  count: number;
};

export type DashboardStats = {
  totalReports: number;
  resolvedCount: number;
  resolvedAtHint1Or2Percent: number;
  medianResolveMs: number | null;
  categories: CategoryCount[];
  includesSampleData: boolean;
};

export function isTopic(value: unknown): value is Topic {
  return value === "aws" || value === "linux" || value === "docker";
}

export function isHintLevel(value: number): value is HintLevel {
  return value === 1 || value === 2 || value === 3;
}
