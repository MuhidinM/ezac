import { describe, expect, it, vi } from "vitest";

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
