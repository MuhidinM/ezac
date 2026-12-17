import { errorFields, logEvent } from "@/lib/api/log";

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The size of a zip's end record (an .xlsx is a zip), which closes the file. */
const END_RECORD = 22;

/**
 * Whether `tail`, the last bytes of `total`, closes a complete zip: the end
 * record is the very last thing, and the directory it points to ends exactly
 * where it starts. A file cut anywhere else fails this.
 */
function closesZip(tail: Uint8Array, total: number): boolean {
  if (tail.length !== END_RECORD) return false;
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  return (
    view.getUint32(0, true) === 0x06054b50 && // "PK\5\6"
    view.getUint16(20, true) === 0 && // no comment after it
    view.getUint32(12, true) + view.getUint32(16, true) === total - END_RECORD // directory size + offset
  );
}

/**
 * An .xlsx body from the gateway, streamed on. beneficiary-service sends the
 * whole assessment template, then drops the connection without ending the
 * response (seen 17 December 2026), and browsers discard a download that ends
 * that way. A connection lost after a complete workbook is taken as the end
 * of the file; one lost earlier still fails, so nobody gets half a file.
 */
export function completeXlsxStream(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let tail = new Uint8Array(0);
  let total = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        total += value.length;
        const joined = new Uint8Array(tail.length + Math.min(value.length, END_RECORD));
        joined.set(tail);
        joined.set(value.subarray(-END_RECORD), tail.length);
        tail = joined.slice(-END_RECORD);
        controller.enqueue(value);
      } catch (error) {
        if (!closesZip(tail, total)) return controller.error(error);
        logEvent("warn", "gateway_download_unterminated", { bytes: total, ...errorFields(error) });
        controller.close();
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
}
