/**
 * A lesson package is everything needed to study one lesson with no network:
 * text, transcript, quiz and any structured blocks. The server stores it in
 * lessons.content; the download manager saves it to IndexedDB.
 * Course content stays in the course's language (not translated by the UI).
 */

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface ReadingContent {
  intro: string;
  sections: Array<{ heading: string; body: string }>;
  tip: string;
}

export type LessonBlock =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'list'; items: string[]; ordered?: boolean }
  | { type: 'code'; language: 'cpp' | 'python' | 'text'; code: string; caption?: string }
  | { type: 'callout'; tone: 'tip' | 'warning' | 'safety'; text: string }
  | { type: 'table'; head: string[]; rows: string[][]; caption?: string }
  /** A built-in SVG diagram, drawn on the device (no image download). */
  | { type: 'diagram'; diagram: string; caption: string }
  /** The offline sketch simulator, preloaded with this sketch. */
  | { type: 'simulator'; sketch: string; parts: SimPart[] }
  | { type: 'exercise'; prompt: string; hint?: string; solution?: string };

/** A part on the simulator's virtual breadboard. */
export type SimPart =
  | { kind: 'led'; pin: number; color: 'red' | 'yellow' | 'green' | 'blue' | 'white'; label?: string }
  | { kind: 'rgb'; pins: [number, number, number]; label?: string }
  | { kind: 'button'; pin: number; label?: string }
  | { kind: 'pot'; pin: string; label?: string }
  /** A slider standing in for an analog sensor. model 'tmp36' converts °C to the sensor's voltage. */
  | { kind: 'sensor'; pin: string; label: string; unit?: string; min: number; max: number; initial?: number; model?: 'raw' | 'tmp36' }
  | { kind: 'ultrasonic'; trig: number; echo: number; label?: string }
  | { kind: 'lcd'; label?: string }
  | { kind: 'buzzer'; pin: number; label?: string }
  | { kind: 'servo'; pin: number; label?: string };

export type LessonTab = 'overview' | 'wiring' | 'code' | 'specs' | 'practice';

export interface LessonSection {
  id: LessonTab;
  blocks: LessonBlock[];
}

/** Capability labels: shown on every lesson so learners know what works where. */
export interface LessonCapabilities {
  worksOffline: boolean;
  simulatorOffline?: boolean;
  needsInternet?: string[];
  needsHardware?: string[];
}

export interface LessonPackage {
  courseId: string;
  lessonKey: string;
  contentVersion: number;
  reading?: ReadingContent;
  transcript?: string[];
  quiz?: QuizQuestion[];
  /** Tabbed, structured lessons (engineering). */
  sections?: LessonSection[];
  capabilities: LessonCapabilities;
  /** Hosted media, when the lesson has any (not downloaded into IndexedDB; cached by the service worker). */
  mediaUrl?: string | null;
  /** Provenance shown beside a generated lesson video. */
  mediaSource?: 'gemini-notebook';
}
