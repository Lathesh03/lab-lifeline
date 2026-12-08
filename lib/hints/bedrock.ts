import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { generateText } from "ai";
import { AppError } from "@/lib/errors";
import type { HintProvider, HintRequest, HintResult } from "@/lib/hints/types";

const INSTRUCTIONS = `You are a lab coach for adult bootcamp learners.
Reply with one JSON object and no markdown.
Keys: "explanation" (plain words, 1 or 2 sentences), "hint" (one hint at the requested level), "category" (a short label such as "IAM permission denied").
A hint guides thinking. It must not include the full fix, a complete command to paste, or a policy document.
Level 1 asks what to look at. Level 2 narrows to the resource or identity. Level 3 names the specific concept to check and still does not give the full command.
Do not invent employer names. Do not repeat secrets. If the text is empty of a real error, say so in the explanation and give a hint about reading the first error line.`;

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
    const prior =
      request.priorHints.length > 0
        ? `Earlier hints, which you must not repeat:\n${request.priorHints.map((hint, index) => `${index + 1}. ${hint}`).join("\n")}`
        : "There are no earlier hints.";

    try {
      const { text } = await generateText({
        model: bedrock(modelId),
        instructions: INSTRUCTIONS,
        prompt: `Topic: ${request.topic ?? "unspecified"}\nHint level: ${request.level}\n${prior}\n\nScrubbed lab output:\n${request.scrubbedText}`,
        temperature: 0.4,
        maxOutputTokens: 600,
      });
      return parseHint(text);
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

function parseHint(text: string): HintResult {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new AppError(
      "The hint service sent a reply we could not read. Nothing was saved. Try again.",
      503,
      "bedrock-parse",
    );
  }
  if (!parsed || typeof parsed !== "object") {
    throw new AppError(
      "The hint service sent a reply we could not read. Nothing was saved. Try again.",
      503,
      "bedrock-parse",
    );
  }
  const record = parsed as Record<string, unknown>;
  const explanation = stringField(record.explanation);
  const hint = stringField(record.hint);
  const category = stringField(record.category);
  if (!explanation || !hint || !category) {
    throw new AppError(
      "The hint service left out part of the reply. Nothing was saved. Try again.",
      503,
      "bedrock-parse",
    );
  }
  return {
    explanation: explanation.slice(0, 600),
    hint: hint.slice(0, 800),
    category: category.slice(0, 80),
  };
}

function stringField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
