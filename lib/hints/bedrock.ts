import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { generateText } from "ai";
import { AppError } from "@/lib/errors";
import { generateTieredHint } from "@/lib/hints/prompt";
import type { HintProvider, HintRequest, HintResult } from "@/lib/hints/types";

export class BedrockHintProvider implements HintProvider {
  readonly name = "bedrock" as const;

  async generate(request: HintRequest): Promise<HintResult> {
    const region = process.env.BEDROCK_REGION;
    const modelId = process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID;
    if (!region) {
      throw new AppError(
        "The hint service has no Bedrock region yet. Connect the Amplify Bedrock integration, then deploy again.",
        503,
        "bedrock-config",
      );
    }
    if (!modelId) {
      throw new AppError(
        "The hint service has no model id. Set AI_MODEL_ID with the Amplify CLI (see the README). It is not stored in the app.",
        503,
        "bedrock-config",
      );
    }

    const bedrock = createAmazonBedrock({
      region,
      credentialProvider: fromNodeProviderChain(),
    });

    try {
      return await generateTieredHint(request, async ({ instructions, prompt }) => {
        const { text } = await generateText({
          model: bedrock(modelId),
          instructions,
          prompt,
          temperature: 0.2,
          maxOutputTokens: 400,
        });
        return text;
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error("Bedrock hint failed", error instanceof Error ? error.name : "error");
      throw new AppError(
        "The hint service is unavailable right now. Your error was not saved. Try again in a minute.",
        503,
        "bedrock",
      );
    }
  }
}
