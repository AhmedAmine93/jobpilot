// Types du noyau partagé entre le serveur et les interfaces.
export interface Analysis {
  index: number;
  coverage: number;
  matched: string[];
  gaps: string[];
  wanted: string[];
}
export const STATUSES: string[];
export const CATEGORIES: string[];
export function normalize(value: unknown): string;
export function safeUrl(url: unknown): string;
export function extractSkills(text: string): string[];
export function analyze(job: Record<string, unknown>, cv: string): Analysis;
