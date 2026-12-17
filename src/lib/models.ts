export const MODELS = [
  { id: "gpt-4o", label: "GPT-4o", description: "Flagship model for complex, multi-step tasks" },
  { id: "gpt-4o-mini", label: "GPT-4o mini", description: "Fast and affordable for everyday questions" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

export const DEFAULT_MODEL: ModelId = "gpt-4o-mini";

export function isModelId(value: unknown): value is ModelId {
  return MODELS.some((m) => m.id === value);
}
