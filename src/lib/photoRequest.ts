// Reading a request body with a hard size limit (the photo inbox takes the biggest bodies in the app).
import "server-only";

/** The JSON body, or the 400/413 to answer with. Stops reading as soon as the limit is passed. */
export async function readLimitedJson<T = unknown>(request: Request, maxBytes: number): Promise<{ body: T } | { error: Response }> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  const tooBig = () => ({ error: Response.json({ error: "Too large" }, { status: 413 }) });
  if (declared > maxBytes) return tooBig();
  if (!request.body) return { error: Response.json({ error: "Invalid JSON" }, { status: 400 }) };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return tooBig();
    }
    chunks.push(value);
  }
  try {
    return { body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as T };
  } catch {
    return { error: Response.json({ error: "Invalid JSON" }, { status: 400 }) };
  }
}
