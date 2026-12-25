export type Word = { t: string; s: number; e: number };
export type Transcript = { lang: string; duration: number; words: Word[]; loudness: number[] };

export type Face = { x: number; y: number; w: number; h: number; score: number }; // 0..1 of the frame
export type FaceSample = { t: number; faces: Face[]; cut: boolean };

export type Layout = "follow" | "split" | "fit";
export type Aspect = "9:16" | "4:5" | "1:1" | "16:9";
export type CaptionStyle = "loud" | "clean" | "karaoke" | "single" | "boxed" | "none";

export type Clip = {
  id: string;
  start: number;
  end: number;
  score: number; // 0..100
  title: string;
  reasons: string[];
  trend?: string;
  post?: string; // caption and hashtags to publish with
  // Edits
  headline: string; // text drawn at the top; empty means none
  layout: Layout | "auto";
  aspect: Aspect;
  captions: CaptionStyle;
  captionY: number; // 0..1
  accent: string;
  tighten: boolean; // cut silences and filler words
  exported?: boolean;
  dub?: Dub;
  look?: Look;
  punch?: boolean; // small zoom cuts between sentences
  mirror?: boolean;
  card?: Card; // closing screen
};

export type Look = "none" | "warm" | "cool" | "vivid" | "mono" | "night";
export type Card = { title: string; button: string; picture?: string }; // picture: a small data URL
export type Span = { s0: number; s1: number; o0: number; o1: number }; // source seconds, then seconds in the finished clip
export type DubLine = { s: number; e: number; from: string; say: string; other?: boolean }; // other: read by the second voice
export type Spoken = { audio: Float32Array; words: Word[]; seconds: number };
export type Dub = { lang: string; voice: string; second?: string; under: number; lines: DubLine[]; made?: { audio: Int16Array; words: Word[]; spans: Span[]; key: string } };

export type SourceInfo = { width: number; height: number; duration: number; fps: number; hasAudio: boolean };
