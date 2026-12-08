export function amplifyConfigured(): boolean {
  return Boolean(process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);
}

export function usingMockHints(): boolean {
  const explicit = process.env.HINT_PROVIDER?.toLowerCase();
  if (explicit === "mock") return true;
  if (explicit === "bedrock") return false;
  return !process.env.BEDROCK_REGION;
}
