// readJson: limit rozmiaru ciała żądania (413) i odporność na zły JSON.
import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, readJson } from "./body";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", body, headers, duplex: "half" } as RequestInit);

describe("readJson", () => {
  it("czyta poprawny JSON", async () => {
    expect(await readJson(post(JSON.stringify({ a: 1 })))).toEqual({ data: { a: 1 } });
  });

  it("zły albo pusty JSON → data: null (trasa sama zwraca 400)", async () => {
    expect(await readJson(post("{nie json"))).toEqual({ data: null });
    expect(await readJson(post(null))).toEqual({ data: null });
  });

  it("za duży Content-Length → 413 bez czytania ciała", async () => {
    const r = await readJson(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }));
    expect("error" in r && r.error.status).toBe(413);
  });

  it("za duże ciało bez Content-Length (strumień) → 413", async () => {
    const big = new TextEncoder().encode(JSON.stringify({ x: "a".repeat(MAX_BODY_BYTES) }));
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < big.length; i += 16_384) c.enqueue(big.slice(i, i + 16_384));
        c.close();
      },
    });
    const r = await readJson(post(stream));
    expect("error" in r).toBe(true);
    if ("error" in r) {
      expect(r.error.status).toBe(413);
      expect(await r.error.json()).toEqual({ error: "Za duże żądanie" });
    }
  });
});
