// What a speech model on this device is to the speaker that reads with it (../device-voice.ts).
import type { Progress } from "./files";

/** A model that is ready: it makes one clip at a time, as a WAV file. */
export interface Engine {
  /** once `signal` aborts it stops and rejects with the code `cancelled`, or, where it cannot stop half-way, ends as usual; rejects with `unread` for a text it cannot say (the next one is asked again) */
  wav(text: string, voice: string, signal: AbortSignal): Promise<Blob>;
  /** gets one more voice of the same model ready; absent when they all come with the model */
  add?(voice: string, progress: Progress, signal: AbortSignal): Promise<void>;
  dispose(): void;
}

export interface DeviceModel {
  /** as Settings names it */
  name: string;
  /** the heading of its voices in the list: the name and what is downloaded */
  group: string;
  /** ids are unique over all models */
  voices: { id: string; name: string }[];
  /** downloads what is missing and starts the model with `voice` ready */
  open(voice: string, progress: Progress, signal: AbortSignal): Promise<Engine>;
}
