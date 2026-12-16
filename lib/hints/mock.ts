import { buildLadder } from "@/lib/hints/ladder";
import type { HintProvider, HintRequest, HintResult } from "@/lib/hints/types";

export class MockHintProvider implements HintProvider {
  readonly name = "mock" as const;

  async generate(request: HintRequest): Promise<HintResult> {
    const ladder = buildLadder(request.scrubbedText, request.topic);
    return {
      explanation: ladder.explanation,
      hint: ladder.hints[request.level - 1] ?? ladder.hints[2],
      category: ladder.category,
    };
  }
}

export const MOCK_NOTICE =
  "Practice hint from the local mock provider. No call was made to Amazon Bedrock.";
