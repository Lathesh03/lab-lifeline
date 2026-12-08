import type { HintLevel, Topic } from "@/lib/types";

export type HintRequest = {
  scrubbedText: string;
  topic: Topic | null;
  level: HintLevel;
  priorHints: string[];
};

export type HintResult = {
  explanation: string;
  hint: string;
  category: string;
};

export interface HintProvider {
  readonly name: "mock" | "bedrock";
  generate(request: HintRequest): Promise<HintResult>;
}
