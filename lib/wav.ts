// Pure: the page writes a recording with `toWav`, and the server reads its length with `wavSeconds`.

/** Samples a second of what `toWav` writes. */
export const SAMPLE_RATE = 16_000;

const HEADER_BYTES = 44;
const FMT_BYTES = 16;
const PCM = 1;
const SAMPLE_BYTES = 2;

function writeTag(view: DataView, at: number, tag: string): void {
  for (let i = 0; i < tag.length; i++) view.setUint8(at + i, tag.charCodeAt(i));
}

function readTag(view: DataView, at: number): string {
  return String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));
}

/** One channel of samples from -1 to 1, taken `SAMPLE_RATE` times a second, as a WAV of 16 bits a sample. */
export function toWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const dataBytes = samples.length * SAMPLE_BYTES;
  const wav = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(wav.buffer);
  writeTag(view, 0, "RIFF");
  view.setUint32(4, wav.length - 8, true);
  writeTag(view, 8, "WAVE");
  writeTag(view, 12, "fmt ");
  view.setUint32(16, FMT_BYTES, true);
  view.setUint16(20, PCM, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * SAMPLE_BYTES, true);
  view.setUint16(32, SAMPLE_BYTES, true);
  view.setUint16(34, SAMPLE_BYTES * 8, true);
  writeTag(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(HEADER_BYTES + i * SAMPLE_BYTES, clamped * (clamped < 0 ? 0x8000 : 0x7fff), true);
  });
  return wav;
}

/** The bytes a second that a `fmt ` chunk gives, or null when it is not PCM or its figures contradict each other. */
function pcmBytesPerSecond(view: DataView, at: number, size: number): number | null {
  if (size < FMT_BYTES || view.getUint16(at, true) !== PCM) return null;
  const channels = view.getUint16(at + 2, true);
  const sampleRate = view.getUint32(at + 4, true);
  const bytesPerSecond = view.getUint32(at + 8, true);
  const frameBytes = view.getUint16(at + 12, true);
  const sampleBits = view.getUint16(at + 14, true);
  const agrees = frameBytes * 8 === channels * sampleBits && bytesPerSecond === sampleRate * frameBytes;
  return agrees && bytesPerSecond > 0 ? bytesPerSecond : null;
}

/** How long a PCM WAV lasts, or null when the bytes are none or end before their sound does. */
export function wavSeconds(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 12 || readTag(view, 0) !== "RIFF" || readTag(view, 8) !== "WAVE") return null;
  let bytesPerSecond: number | null = null;
  let at = 12;
  while (at + 8 <= view.byteLength) {
    const tag = readTag(view, at);
    const size = view.getUint32(at + 4, true);
    const start = at + 8;
    if (start + size > view.byteLength) return null;
    if (tag === "fmt ") bytesPerSecond = pcmBytesPerSecond(view, start, size);
    if (tag === "data") return bytesPerSecond === null ? null : size / bytesPerSecond;
    // A chunk of an odd size is followed by one empty byte.
    at = start + size + (size % 2);
  }
  return null;
}
