import { usingMockHints } from "@/lib/config";
import { BedrockHintProvider } from "@/lib/hints/bedrock";
import { MockHintProvider } from "@/lib/hints/mock";
import type { HintProvider } from "@/lib/hints/types";

export function createHintProvider(): HintProvider {
  if (usingMockHints()) return new MockHintProvider();
  return new BedrockHintProvider();
}

export type { HintProvider, HintRequest, HintResult } from "@/lib/hints/types";
