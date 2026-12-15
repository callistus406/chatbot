// Server-only: never import from a "use client" file.
function required(name: "OPENAI_API_KEY" | "MONGODB_URI"): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. See .env.example.`);
  }
  return value;
}

export const env = {
  get openaiApiKey() {
    return required("OPENAI_API_KEY");
  },
  get mongodbUri() {
    return required("MONGODB_URI");
  },
};
