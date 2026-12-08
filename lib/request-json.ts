export class InvalidRequestError extends Error {}

export async function readJson(request: Request, maxBytes = 24_000): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidRequestError("Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new InvalidRequestError("Request is too large."); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof InvalidRequestError) throw error;
    throw new InvalidRequestError("Please send valid form data.");
  }
}
