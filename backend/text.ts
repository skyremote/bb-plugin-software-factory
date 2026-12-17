// Labels and identifiers. Anything free-form is cleaned and cut before use.
import { createHash } from "node:crypto";

export const token = (id: unknown): string =>
  createHash("sha256").update(String(id)).digest("hex").slice(0, 14);

export const tidy = (raw: unknown, max = 56): string =>
  String(raw || "").replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export const slug = (raw: unknown, max = 60): string =>
  /^[a-zA-Z0-9_][a-zA-Z0-9_./:+-]*$/.test(String(raw || "")) ? String(raw).slice(0, max) : "";

export const titleCase = (raw: string): string =>
  raw.replace(/[_-]+/g, " ").replace(/^\w/, (first) => first.toUpperCase());

export function stamp(value: unknown): number | null;
export function stamp(value: unknown, fallback: number): number;
export function stamp(value: unknown, fallback: number | null = null): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 1400000000000 && value < 4000000000000
    ? value : fallback;
}

export interface Actor { who: string; model: string; provider: string }

/** Names an agent by model family, then by provider. */
export function actor(rawProvider: unknown, rawModel: unknown): Actor {
  const model = slug(rawModel);
  const provider = slug(rawProvider, 40);
  const named = model.match(/(?:^|[-_/.])(fable|opus|sonnet|haiku|neon|carbon|argon|hydrogen)(?=$|[-_/.])/i);
  const family = model.match(/(?:^|[-_/.])(codex|gemini)(?=$|[-_/.])/i);
  const who = named ? titleCase(named[1]!)
    : provider === "codex" ? "Codex"
    : family ? titleCase(family[1]!)
    : titleCase(model || provider || "Agent");
  return { who, model, provider };
}
