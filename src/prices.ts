// Official list prices in dollars per million tokens: [fresh input, cache write, cache read, output].
// Read on 21 December 2026 from platform.claude.com, developers.openai.com and ai.google.dev pricing pages.
// Cache write is the five minute rate. Providers that do not charge for it use the input price.
export type Price = [fresh: number, write: number, read: number, out: number];
export const PRICES: Record<string, Price> = {
  "claude-fable-5.2": [8, 10, 0.2, 40], "claude-mythos-5.2": [8, 10, 0.2, 40],
  "claude-fable-5.1": [10, 12.5, 0.25, 50], "claude-mythos-5.1": [10, 12.5, 0.25, 50],
  "claude-fable-5": [10, 12.5, 1, 50], "claude-mythos-5": [10, 12.5, 1, 50],
  "claude-opus-5.5": [4, 5, 0.2, 20], "claude-opus-5": [5, 6.25, 0.5, 25],
  "claude-opus-4.8": [5, 6.25, 0.5, 25], "claude-opus-4.7": [5, 6.25, 0.5, 25],
  "claude-opus-4.6": [5, 6.25, 0.5, 25], "claude-opus-4.5": [5, 6.25, 0.5, 25],
  "claude-opus-4.1": [15, 18.75, 1.5, 75], "claude-opus-4": [15, 18.75, 1.5, 75],
  "claude-sonnet-5.5": [2, 2.5, 0.1, 10], "claude-sonnet-5": [2, 2.5, 0.2, 10],
  "claude-sonnet-4.6": [3, 3.75, 0.3, 15], "claude-sonnet-4.5": [3, 3.75, 0.3, 15], "claude-sonnet-4": [3, 3.75, 0.3, 15],
  "claude-haiku-5.5": [0.5, 0.625, 0.05, 2.5], "claude-haiku-4.5": [1, 1.25, 0.1, 5],
  "gpt-6.3-astra": [8, 10, 0.4, 40], "gpt-6.2-astra": [8, 10, 0.4, 40], "gpt-6-astra": [10, 12.5, 1, 50],
  "gpt-6.2-sol": [2, 2.5, 0.1, 10], "gpt-6.1-sol": [2, 2.5, 0.1, 10], "gpt-6-sol": [2, 2.5, 0.2, 10],
  "gpt-6.1-terra": [1, 1.25, 0.05, 5], "gpt-6-luna": [0.1, 0.125, 0.01, 0.5],
  "gpt-5.6-sol": [5, 6.25, 0.5, 30], "gpt-5.6-terra": [2, 2.5, 0.2, 12], "gpt-5.6-luna": [0.2, 0.25, 0.02, 1.2],
  "gpt-5.5": [5, 5, 0.5, 30], "gpt-5.4": [2.5, 2.5, 0.25, 15], "gpt-5.4-mini": [0.75, 0.75, 0.075, 4.5],
  "gpt-5.3-codex": [1.75, 1.75, 0.175, 14], "gpt-5.2": [1.75, 1.75, 0.175, 14], "gpt-5.1": [1.25, 1.25, 0.125, 10], "gpt-5": [1.25, 1.25, 0.125, 10],
  "gemini-4-carbon": [4, 4, 0.2, 20], "gemini-4-neon": [3, 3, 0.15, 15],
  "gemini-4-helium": [1.5, 1.5, 0.075, 7.5], "gemini-4-hydrogen": [1.5, 1.5, 0.075, 7.5],
  "gemini-3.1-pro": [2, 2, 0.2, 12], "gemini-3-pro": [2, 2, 0.2, 12], "gemini-3.8-flash": [0.75, 0.75, 0.075, 3.75], "gemini-3.6-flash": [0.75, 0.75, 0.075, 3.75],
  "gemini-3-flash": [0.5, 0.5, 0.05, 3], "gemini-2.5-pro": [1.25, 1.25, 0.125, 10],
  // From the vendors' own pages, collected by the council.
  "composer-1": [1.25, 1.25, 0.125, 10], "composer-2": [0.5, 0.5, 0.2, 2.5], "grok-4": [2, 2, 0.5, 6],
};
