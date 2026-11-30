"use client";

import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { CheckIcon, EyeIcon, EyeOffIcon, XIcon } from "lucide-react";

import { passwordChecks } from "@/lib/account/password";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { cn } from "@/lib/utils";

/** Small building blocks for the donor pages, in the public site's style. */

export function Card({ title, intro, children, id }: { title?: string; intro?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-28 rounded-2xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
      {title ? <h2 className="font-serif-display text-2xl tracking-[-0.5px] text-navy">{title}</h2> : null}
      {intro ? <p className="mt-2 text-sm leading-relaxed text-muted-ink">{intro}</p> : null}
      <div className={title || intro ? "mt-5" : undefined}>{children}</div>
    </section>
  );
}

const INPUT =
  "h-11 w-full min-w-0 rounded-xl border border-black/10 bg-white px-4 text-sm text-navy outline-none focus:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 disabled:opacity-60";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      {children(id, hintId)}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-ink">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(INPUT, className)} {...props} />;
}

export function SelectInput({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(INPUT, "pe-8", className)} {...props} />;
}

/** A password field with a show/hide toggle. */
export function PasswordInput({
  labels,
  ...props
}: ComponentProps<"input"> & { labels: Pick<Dictionary["account"]["password"], "show" | "hide"> }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input type={visible ? "text" : "password"} className={cn(INPUT, "pe-11")} {...props} />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        className="absolute inset-y-0 end-0 flex w-11 items-center justify-center text-muted-ink hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 rounded-e-xl"
        aria-label={visible ? labels.hide : labels.show}
        title={visible ? labels.hide : labels.show}
      >
        {visible ? <EyeOffIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

export function PrimaryButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-medium text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export function SecondaryButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-black/10 bg-white px-5 text-sm text-navy transition hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/** A message under a form; `role="alert"` for errors so screen readers announce it. */
export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl px-4 py-3 text-sm",
        tone === "error" && "bg-accent-ink/[0.06] text-accent-ink",
        tone === "success" && "bg-brand/[0.08] text-brand",
        tone === "info" && "bg-black/[0.04] text-navy",
      )}
    >
      {children}
    </p>
  );
}

/** The password rules, ticked off as the donor types. */
export function PasswordRules({ password, t }: { password: string; t: Dictionary["account"]["password"] }) {
  const checks = passwordChecks(password);
  const rules = [
    ["length", t.length],
    ["upper", t.upper],
    ["lower", t.lower],
    ["digit", t.digit],
    ["symbol", t.symbol],
  ] as const;
  return (
    <div className="text-xs text-muted-ink">
      <p>{t.rulesTitle}</p>
      <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
        {rules.map(([key, label]) => (
          <li key={key} className={cn("flex items-center gap-1.5", checks[key] && "text-brand")}>
            {checks[key] ? <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" /> : <XIcon className="h-3.5 w-3.5" aria-hidden="true" />}
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
