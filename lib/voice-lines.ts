// A reading on its way: the lines it comes in, when its sentences begin, and which of them is heard. Pure.

export const VOICE_SAMPLE_RATE = 24_000;

/** The lines of a body as they come, the empty ones left out. Throws where the body breaks off. */
export async function* linesOf(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const lines = (rest + (done ? decoder.decode() : decoder.decode(value, { stream: true }))).split("\n");
      rest = done ? "" : (lines.pop() ?? "");
      for (const line of lines) if (line.trim() !== "") yield line;
      if (done) return;
    }
  } finally {
    // One that broke off cannot be cancelled any more.
    await reader.cancel().catch(() => undefined);
  }
}

/** The one text that `sentences` are read as. */
export function joined(sentences: readonly string[]): string {
  return sentences.join(" ");
}

/** Finds when each of `sentences` begins in the times of the characters of `joined(sentences)`, which come bit by bit. */
export function beginningsOf(sentences: readonly string[]) {
  const starts: number[] = [];
  let length = 0;
  for (const sentence of sentences) {
    starts.push(length);
    // A character of the voice is a code point.
    length += [...sentence].length + 1;
  }
  let seen = 0;
  let next = 0;
  return {
    /** Of the sentences that begin among the characters whose times come now. */
    take(times: readonly number[]): number[] {
      const begins: number[] = [];
      for (; next < starts.length && starts[next] < seen + times.length; next += 1) begins.push(times[starts[next] - seen]);
      seen += times.length;
      return begins;
    },
    haveAllBegun: () => next === starts.length,
  };
}

/** A piece of the sound in the queue: when it is played, by the clock of the player, and where in the whole sound it stands. */
export interface QueuedPiece {
  at: number;
  from: number;
  seconds: number;
}

/** Where in the whole sound the player is at `now`; null before the first piece. In a gap it stays where the sound stopped. */
export function placeAt(queue: readonly QueuedPiece[], now: number): number | null {
  const piece = queue.findLast(({ at }) => at <= now);
  return piece === undefined ? null : piece.from + Math.min(now - piece.at, piece.seconds);
}

/** The sentence that is heard at a place of the sound. The first is heard from the first sound on. */
export function sentenceAt(begins: readonly number[], place: number): number {
  return Math.max(0, begins.findLastIndex((begin) => begin <= place));
}
