// Wspólne czytanie JSON-a w trasach API z limitem rozmiaru. Tylko serwer.
// Bez limitu jedno żądanie z ciałem na kilkaset MB zajęłoby pamięć procesu (SQLite i jeden proces na małym VPS).

/** ~100 KB: największe prawdziwe ciało (sync zamka z 500 zdarzeniami) ma kilkadziesiąt KB. */
export const MAX_BODY_BYTES = 100_000;

export const tooLarge = () => Response.json({ error: "Za duże żądanie" }, { status: 413 });

/**
 * Czyta ciało jako JSON. Za duże → `{ error: 413 }`, niepoprawny JSON albo puste → `{ data: null }`.
 * Najpierw sprawdza nagłówek Content-Length, potem faktyczną liczbę bajtów (nagłówek może kłamać albo go nie być).
 */
export async function readJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<{ data: unknown } | { error: Response }> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { error: tooLarge() };
  if (!request.body) return { data: null };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return { error: tooLarge() };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return { data: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { data: null };
  }
}
