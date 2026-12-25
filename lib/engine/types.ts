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
};

export type SourceInfo = { width: number; height: number; duration: number; fps: number; hasAudio: boolean };
