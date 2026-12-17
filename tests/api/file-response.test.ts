import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { safeFileResponse } from "@/lib/api/bff";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function upstream(headers: Record<string, string>) {
  return new Response("12345", { headers: { "Content-Type": XLSX, ...headers } });
}

describe("safeFileResponse", () => {
  it("passes the length of an uncompressed file on", () => {
    expect(safeFileResponse(upstream({ "Content-Length": "5" })).headers.get("Content-Length")).toBe("5");
  });

  // fetch() has already decompressed the body, but the header still counts the
  // compressed bytes: sent on, the browser aborts the download.
  it("drops the length of a compressed answer", async () => {
    const response = safeFileResponse(upstream({ "Content-Length": "25", "Content-Encoding": "gzip" }));
    expect(response.headers.get("Content-Length")).toBeNull();
    expect(response.headers.get("Content-Encoding")).toBeNull();
    expect(await response.text()).toBe("12345");
  });
});

describe("an .xlsx whose connection drops", () => {
  /** The smallest valid zip: an empty directory at `offset`, then its end record. */
  function workbook(offset = 40): Uint8Array {
    const bytes = new Uint8Array(offset + 22).fill(7);
    const end = new DataView(bytes.buffer, offset);
    end.setUint32(0, 0x06054b50, true);
    end.setUint32(12, 0, true);
    end.setUint32(16, offset, true);
    end.setUint16(20, 0, true);
    return bytes;
  }

  function droppedAfter(bytes: Uint8Array, chunk: number, type = XLSX) {
    let at = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (at >= bytes.length) return controller.error(new TypeError("terminated"));
        controller.enqueue(bytes.slice(at, at + chunk));
        at += chunk;
      },
    });
    return safeFileResponse(new Response(body, { headers: { "Content-Type": type } }));
  }

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([1, 10, 1000])("keeps a complete workbook (chunks of %i)", async (chunk) => {
    const file = workbook();
    expect(new Uint8Array(await droppedAfter(file, chunk).arrayBuffer())).toEqual(file);
  });

  it("still fails when the workbook was cut short", async () => {
    await expect(droppedAfter(workbook().slice(0, -1), 10).arrayBuffer()).rejects.toThrow("terminated");
  });

  it("still fails when bytes are missing before the end record", async () => {
    await expect(droppedAfter(workbook().slice(5), 10).arrayBuffer()).rejects.toThrow("terminated");
  });

  it("leaves other file types alone", async () => {
    await expect(droppedAfter(workbook(), 10, "text/csv").arrayBuffer()).rejects.toThrow("terminated");
  });
});
