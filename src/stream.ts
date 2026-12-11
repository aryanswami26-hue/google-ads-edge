/**
 * Reads a JSON array from a Web ReadableStream and yields each top-level
 * element as soon as it is complete, without buffering the whole body.
 * The Google Ads searchStream endpoint answers with such an array of
 * objects (`[{ "results": [...] }, ...]`). Works wherever Web streams do:
 * Cloudflare Workers, Vercel Edge, Deno, Bun, browsers and Node 18+.
 */
export async function* parseJsonArrayStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<unknown, void, undefined> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let index = 0;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let start = -1;
  let sawArray = false;
  let finished = false;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      for (; index < buffer.length; index++) {
        const char = buffer[index];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === "\\") escaped = true;
          else if (char === '"') inString = false;
          continue;
        }
        if (char === '"') {
          inString = true;
        } else if (char === "{" || char === "[") {
          depth++;
          if (depth === 1) sawArray = true;
          else if (depth === 2 && start < 0) start = index;
        } else if (char === "}" || char === "]") {
          depth--;
          if (depth < 0) throw new SyntaxError("Unexpected closing bracket in stream");
          if (depth === 1 && start >= 0) {
            yield JSON.parse(buffer.slice(start, index + 1));
            buffer = buffer.slice(index + 1);
            index = -1;
            start = -1;
          }
        }
      }
      if (start < 0) {
        // Everything read so far is separators or whitespace: drop it.
        buffer = "";
        index = 0;
      }
      if (done) break;
    }
    if (!sawArray || depth !== 0 || inString) {
      throw new SyntaxError("Stream ended before the JSON array was complete");
    }
    finished = true;
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
