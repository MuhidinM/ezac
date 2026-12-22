"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { bffFetch } from "@/lib/api/bff-fetch";
import { donorErrorKey } from "@/lib/account/errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

/**
 * Browser side of the donor BFF (app/bff/donor/*). Same-origin calls only;
 * the donor's tokens stay in HttpOnly cookies the page never sees.
 */

export type DonorFailure = {
  ok: false;
  /** 0 when there was no answer at all (offline). */
  status: number;
  code: string | null;
  data: unknown;
};

export type DonorResult<T> = { ok: true; data: T } | DonorFailure;

type Envelope = { success?: boolean; data?: unknown; code?: string };

export async function donorRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<DonorResult<T>> {
  let response: Response;
  try {
    response = await bffFetch(`/bff/donor/${path}`, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, status: 0, code: null, data: null };
  }
  const body = (await response.json().catch(() => null)) as Envelope | null;
  if (response.ok && body?.success !== false) return { ok: true, data: (body?.data ?? null) as T };
  return {
    ok: false,
    status: response.status,
    code: typeof body?.code === "string" ? body.code : null,
    data: body?.data ?? null,
  };
}

type Errors = Dictionary["account"]["errors"];

/** The donor's sentence for a failed call, with attempts left filled in where the service says. */
export function failureText(errors: Errors, failure: DonorFailure): string {
  const key = donorErrorKey(failure.code, failure.status);
  const data = failure.data && typeof failure.data === "object" ? (failure.data as Record<string, unknown>) : {};
  const left = typeof data.attemptsLeft === "number" ? data.attemptsLeft : "?";
  return format(errors[key], { n: left });
}

/**
 * GET a donor BFF path and keep the answer; `null` skips. A 401 calls
 * `onSessionEnded` (the page sends the donor to sign in). `reload()` fetches again.
 */
export function useDonorResource<T>(path: string | null, onSessionEnded: () => void) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string | null; result?: DonorResult<T> }>({ key: null });
  const key = path ? `${path}#${nonce}` : null;
  const ended = useRef(onSessionEnded);
  useEffect(() => {
    ended.current = onSessionEnded;
  });

  useEffect(() => {
    if (!path || !key) return;
    let cancelled = false;
    void donorRequest<T>(path).then((result) => {
      if (cancelled) return;
      if (!result.ok && result.status === 401) ended.current();
      setState({ key, result });
    });
    return () => {
      cancelled = true;
    };
  }, [path, key]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  const current = state.key === key ? state.result : undefined;
  return {
    data: current?.ok ? current.data : undefined,
    failure: current && !current.ok ? current : undefined,
    loading: !!key && !current,
    reload,
  };
}

/** Download a file from the donor BFF (statement, certificate) without leaving the page. */
export async function downloadDonorFile(path: string, fallbackName: string): Promise<DonorResult<null>> {
  let response: Response;
  try {
    response = await fetch(`/bff/donor/${path}`, { cache: "no-store", credentials: "same-origin" });
  } catch {
    return { ok: false, status: 0, code: null, data: null };
  }
  const type = response.headers.get("Content-Type") ?? "";
  if (!response.ok || type.includes("application/json")) {
    const body = (await response.json().catch(() => null)) as Envelope | null;
    return { ok: false, status: response.ok ? 502 : response.status, code: body?.code ?? null, data: body?.data ?? null };
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const named = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  const name = named && /^[\w.-]{1,100}$/.test(named) ? named : fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true, data: null };
}
