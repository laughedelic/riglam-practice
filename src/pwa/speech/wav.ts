/** One channel of samples (−1 to 1) as a 16-bit WAV file. */
export function toWav(samples: Float32Array, rate: number): ArrayBuffer {
  const bytes = new ArrayBuffer(44 + samples.length * 2), d = new DataView(bytes);
  const word = (at: number, s: string) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); d.setUint32(4, 36 + samples.length * 2, true); word(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); word(36, "data"); d.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return bytes;
}

/** How long a WAV file lasts, in seconds; 0 when it is not one. */
export async function wavSeconds(blob: Blob): Promise<number> {
  if (blob.size < 44) return 0;
  const perSecond = new DataView(await blob.slice(28, 32).arrayBuffer()).getUint32(0, true);
  return perSecond ? (blob.size - 44) / perSecond : 0;
}
