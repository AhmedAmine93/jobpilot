export type CallPhase =
  | 'idle'
  | 'calling'
  | 'listening'
  | 'hearing'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'reconnecting'
  | 'ended';
export interface CallState {
  phase: CallPhase;
  muted: boolean;
  /** Vrai seulement quand le micro est réellement ouvert. */
  mic: boolean;
  level: number;
  heard: string;
  answer: string;
  error: string;
  startedAt: number | null;
  voice: string;
  seconds?: number;
}
export type ReplyEvent = { type: string; text?: string; kind?: 'avis'; error?: string; message?: unknown };
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function partsOf(m: Record<string, any>): { facts: string; advice: string };
export const ADVICE_LABEL: string;
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function offerOf(s: Record<string, any>): { label: string; closed: boolean };
export interface CallLink {
  warm(): Promise<unknown>;
  hear(audio: string): Promise<{ text: string }>;
  say(text: string): Promise<{ audio: string }>;
  ask(text: string, onEvent: (event: ReplyEvent) => void, signal: AbortSignal): Promise<void>;
  hangup(seconds: number): Promise<unknown>;
}
export interface Call {
  start(options?: { pcVoice?: boolean }): Promise<void>;
  hangup(reason?: string): Promise<void>;
  mute(value: boolean): void;
  interrupt(): void;
  state(): CallState;
}
export function createCall(options: { link: CallLink; show(state: CallState): void; workletUrl?: string }): Call;
/** Lit une réponse au fil de l'eau : une ligne JSON par événement. */
export function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: ReplyEvent) => void): Promise<void>;
export const PHASES: Record<CallPhase, string>;
