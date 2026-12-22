"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { Ban, Check, Copy, Download, Pencil, Plus, RefreshCw, X } from "lucide-react";

import { HouseholdCode } from "@/components/beneficiary/household-code";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";

import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { ListPagination } from "@/components/dashboard/list-pagination";
import { Panel } from "@/components/dashboard/panel";
import { TableMessageRow, TableSkeletonRows } from "@/components/dashboard/table-states";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiClient } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import type {
  PaginatedItems,
  RegistrationCodeItem,
  RegistrationCodeStatus,
} from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { formatCode, normalizeCode } from "@/lib/beneficiary/code";
import { formatDateTime } from "@/lib/beneficiary/format";
import { BRANCH_CODE_MISSING } from "@/lib/branches/branch-code";
import { copyToClipboard } from "@/lib/clipboard";

const PAGE_SIZE = 20;

const STATUS: Record<RegistrationCodeStatus, { label: string; tone: BadgeTone }> = {
  AVAILABLE: { label: "Available", tone: "success" },
  RESERVED: { label: "Reserved", tone: "info" },
  CONSUMED: { label: "Used", tone: "navy" },
  REVOKED: { label: "Revoked", tone: "neutral" },
};

const TABS: { status: RegistrationCodeStatus | ""; label: string }[] = [
  { status: "", label: "All" },
  { status: "AVAILABLE", label: "Available" },
  { status: "RESERVED", label: "Reserved" },
  { status: "CONSUMED", label: "Used" },
  { status: "REVOKED", label: "Revoked" },
];

/** A used code also names the household and its BIN (the code it registered with). */
type UsedCode = RegistrationCodeItem & { beneficiaryName?: string | null; bin?: string | null };

/** Who used a code. HQ staff get a link to the household's record. */
function CodeBeneficiary({ item, link }: { item: UsedCode; link: boolean }) {
  const id = item.beneficiaryId ?? "";
  const label = item.beneficiaryName?.trim() || `Beneficiary #${id}`;
  const bin = item.bin?.trim();
  const sameAsCode = !!bin && normalizeCode(bin) === normalizeCode(item.code);

  return (
    <div>
      {link ? (
        <Link href={`/dashboard/beneficiary/${id}`} className="text-brand hover:underline">
          {label}
        </Link>
      ) : (
        <span className="text-navy">{label}</span>
      )}
      {/* The BIN is usually the code itself; show it only when it differs. */}
      {bin && !sameAsCode ? <p className="font-mono text-xs text-black/60">BIN {formatCode(bin)}</p> : null}
    </div>
  );
}

type Props = {
  /** API path that returns PaginatedItems<RegistrationCodeItem> */
  listPath: string;
  /** When set, shows the generate-codes action that POSTs here */
  generatePath?: string;
  /** Link consumed codes to beneficiary profiles (HQ staff only). */
  linkBeneficiaries?: boolean;
  /** Shown in place of the generate action when codes can't be generated (e.g. inactive branch). */
  generateBlockedNote?: string;
  /** Admin codes path; enables single and bulk revoke. */
  revokeBasePath?: string;
  /** Unused codes right now; turns off "Revoke available" at 0 and names the count. */
  availableCount?: number | null;
  /** Called after codes are generated successfully */
  onGenerated?: (codes: string[]) => void;
  /** Opens the branch's edit form; offered when generating fails for want of a branch code. */
  onAddBranchCode?: () => void;
};

export function BranchCodesPanel({
  listPath,
  generatePath,
  generateBlockedNote,
  linkBeneficiaries,
  revokeBasePath,
  availableCount,
  onGenerated,
  onAddBranchCode,
}: Props) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<RegistrationCodeStatus | "">("");
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generated, setGenerated] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  // null = closed, "all" = every available code, otherwise one code.
  const [revokeTarget, setRevokeTarget] = useState<RegistrationCodeItem | "all" | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  // Count when the bulk dialog opened, so the title doesn't change while it closes.
  const [revokeAllCount, setRevokeAllCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // "copied" / "failed" for the listed-codes copy button, keyed by what was listed.
  const [listedCopy, setListedCopy] = useState<{ key: string; ok: boolean } | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (status) params.set("status", status);
  const separator = listPath.includes("?") ? "&" : "?";
  const { data, error, isLoading, reload } = useResource<PaginatedItems<RegistrationCodeItem>>(
    `${listPath}${separator}${params.toString()}`,
  );
  const rows = data?.items ?? [];
  // The codes on screen (this tab and page), for handing out or printing.
  const listedCodes = rows.map((item) => formatCode(item.code));
  const listedKey = `${status}:${page}:${listedCodes.join(",")}`;
  const listedCopied = listedCopy?.key === listedKey ? listedCopy.ok : null;
  const listedName = `registration-codes${status ? `-${STATUS[status].label.toLowerCase()}` : ""}-page-${page}.txt`;

  return (
    <div className="space-y-4">
      {generated ? (
        <InlineAlert
          tone="success"
          title={`${generated.length} new code${generated.length === 1 ? "" : "s"} generated`}
          action={
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => setCopied(await copyToClipboard(generated.join("\n")))}
              >
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy all"}
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`data:text/plain;charset=utf-8,${encodeURIComponent(generated.join("\n"))}`}
                  download="registration-codes.txt"
                >
                  <Download />
                  .txt
                </a>
              </Button>
              <Button variant="ghost" size="sm" aria-label="Close the list of new codes" onClick={() => setGenerated(null)}>
                <X />
              </Button>
            </div>
          }
        >
          <pre className="mt-2 max-h-32 overflow-auto font-mono text-xs">{generated.join("\n")}</pre>
        </InlineAlert>
      ) : null}

      <Panel
        title="Registration codes"
        description="Single-use codes households register with. The code they use becomes their household code (BIN)."
        flush
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={reload} disabled={isLoading}>
              <RefreshCw />
              Refresh
            </Button>
            {revokeBasePath ? (
              <Button
                variant="destructive-ghost"
                size="sm"
                onClick={() => {
                  setRevokeAllCount(availableCount ?? null);
                  setRevokeTarget("all");
                }}
                disabled={availableCount === 0}
              >
                <Ban />
                Revoke available{availableCount != null ? ` (${availableCount})` : ""}
              </Button>
            ) : null}
            {generatePath ? (
              <Button size="sm" onClick={() => setGenerateOpen(true)}>
                <Plus />
                Generate codes
              </Button>
            ) : null}
          </>
        }
      >
        {!generatePath && generateBlockedNote ? (
          <p className="border-b border-black/[0.06] px-5 py-3 text-sm text-black/60">{generateBlockedNote}</p>
        ) : null}
        <Tabs
          value={status}
          onValueChange={(value) => {
            setPage(1);
            setStatus(value as RegistrationCodeStatus | "");
          }}
          activationMode="manual"
        >
          <TabsList aria-label="Code status" className="pt-0">
            {TABS.map((tab) => (
              <TabsTrigger key={tab.label} value={tab.status}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={status}>
            {error || notice ? (
              <div className="space-y-2 px-5 pt-4">
                <ErrorAlert error={error} onRetry={reload} />
                {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
              </div>
            ) : null}

            {listedCodes.length > 0 ? (
              <div className="flex flex-wrap items-center justify-end gap-2 px-5 pt-3">
                <p className="mr-auto text-xs text-black/60">
                  {listedCodes.length} code{listedCodes.length === 1 ? "" : "s"} listed
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => setListedCopy({ key: listedKey, ok: await copyToClipboard(listedCodes.join("\n")) })}
                >
                  {listedCopied ? <Check /> : <Copy />}
                  {listedCopied ? "Copied" : "Copy listed codes"}
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={`data:text/plain;charset=utf-8,${encodeURIComponent(listedCodes.join("\n"))}`}
                    download={listedName}
                  >
                    <Download />
                    Download for printing (.txt)
                  </a>
                </Button>
                {listedCopied === false ? (
                  <p role="alert" className="w-full text-right text-xs text-rose-700">
                    Copying didn&apos;t work. Use the download instead.
                  </p>
                ) : null}
              </div>
            ) : null}

            <Table>
              <TableHeader>
                <TableRow className="bg-black/[0.015]">
                  <TableHead className="pl-5">Code</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Beneficiary</TableHead>
                  <TableHead>Used</TableHead>
                  <TableHead className={revokeBasePath ? undefined : "pr-5"}>Created</TableHead>
                  {revokeBasePath ? (
                    <TableHead className="pr-5 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && rows.length === 0 ? (
                  <TableSkeletonRows colSpan={revokeBasePath ? 6 : 5} />
                ) : rows.length === 0 ? (
                  <TableMessageRow colSpan={revokeBasePath ? 6 : 5}>
                    {status ? "No codes with this status." : "No registration codes yet."}
                  </TableMessageRow>
                ) : (
                  rows.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="pl-5">
                        <HouseholdCode code={item.code} />
                      </TableCell>
                      <TableCell>
                        <Badge tone={STATUS[item.status]?.tone ?? "neutral"}>
                          {STATUS[item.status]?.label ?? item.status}
                        </Badge>
                        {item.status === "REVOKED" && item.revokeReason ? (
                          <p className="mt-1 max-w-48 truncate text-xs text-black/60" title={item.revokeReason}>
                            {item.revokeReason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {item.beneficiaryId ? (
                          <CodeBeneficiary item={item} link={!!linkBeneficiaries} />
                        ) : (
                          <span className="text-black/60">—</span>
                        )}
                      </TableCell>
                      <TableCell>{formatDateTime(item.consumedAt)}</TableCell>
                      <TableCell className={revokeBasePath ? undefined : "pr-5"}>{formatDateTime(item.createdAt)}</TableCell>
                      {revokeBasePath ? (
                        <TableCell className="pr-5 text-right">
                          {item.status === "AVAILABLE" || item.status === "RESERVED" ? (
                            <Button variant="destructive-ghost" size="sm" onClick={() => setRevokeTarget(item)}>
                              Revoke<span className="sr-only"> {formatCode(item.code)}</span>
                            </Button>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <ListPagination
              page={page}
              pageSize={PAGE_SIZE}
              totalItems={data?.pagination.totalItems ?? 0}
              totalPages={data?.pagination.totalPages ?? 1}
              disabled={isLoading}
              onPageChange={setPage}
            />
          </TabsContent>
        </Tabs>
      </Panel>

      {revokeBasePath ? (
        <ConfirmDialog
          open={revokeTarget !== null}
          onOpenChange={(open) => (open ? null : setRevokeTarget(null))}
          title={
            revokeTarget === "all"
              ? revokeAllCount != null
                ? `Revoke ${revokeAllCount === 1 ? "the 1 available code" : `all ${revokeAllCount} available codes`}?`
                : "Revoke every available code?"
              : `Revoke ${revokeTarget ? formatCode(revokeTarget.code) : "code"}?`
          }
          description={
            revokeTarget === "all"
              ? "All unused codes of this branch stop working immediately. Used codes are not affected."
              : "This code stops working immediately and can't be restored."
          }
          confirmLabel="Revoke"
          destructive
          confirmDisabled={!revokeReason.trim()}
          onConfirm={async () => {
            if (!revokeTarget) return;
            if (revokeTarget === "all") {
              const result = await apiClient<{ revoked: number }>(`${revokeBasePath}/revoke`, {
                method: "POST",
                body: JSON.stringify({ allAvailable: true, reason: revokeReason.trim() }),
              });
              setNotice(`${result.revoked} code${result.revoked === 1 ? "" : "s"} revoked.`);
            } else {
              await apiClient(`${revokeBasePath}/${encodeURIComponent(revokeTarget.id)}`, {
                method: "PATCH",
                body: JSON.stringify({ status: "REVOKED", reason: revokeReason.trim() }),
              });
              setNotice(`${formatCode(revokeTarget.code)} revoked.`);
            }
            setRevokeReason("");
            // The banner of new codes may list codes that are now revoked.
            setGenerated(null);
            reload();
            onGenerated?.([]);
          }}
        >
          <FormField label="Reason" htmlFor="revoke-reason" required>
            <Textarea
              id="revoke-reason"
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              placeholder="e.g. Printed batch lost"
            />
          </FormField>
        </ConfirmDialog>
      ) : null}

      {generatePath ? (
        <GenerateCodesDialog
          open={generateOpen}
          onOpenChange={setGenerateOpen}
          path={generatePath}
          onAddBranchCode={onAddBranchCode}
          onGenerated={(codes) => {
            setGenerated(codes.map((code) => formatCode(code)));
            setCopied(false);
            setPage(1);
            reload();
            onGenerated?.(codes);
          }}
        />
      ) : null}
    </div>
  );
}

function GenerateCodesDialog({
  open,
  onOpenChange,
  path,
  onGenerated,
  onAddBranchCode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  path: string;
  onGenerated: (codes: string[]) => void;
  onAddBranchCode?: () => void;
}) {
  const [quantity, setQuantity] = useState("50");
  const [error, setError] = useState<string | null>(null);
  // 409 BRANCH_CODE_MISSING: new codes carry the branch code, so it comes first.
  const [needsBranchCode, setNeedsBranchCode] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
      setError("Enter a whole number between 1 and 500.");
      return;
    }
    setIsGenerating(true);
    setError(null);
    setNeedsBranchCode(false);
    try {
      const codes = await apiClient<string[]>(path, {
        method: "POST",
        body: JSON.stringify({ quantity: qty }),
      });
      onGenerated(codes);
      onOpenChange(false);
    } catch (generateError) {
      if (generateError instanceof ApiError && generateError.code === BRANCH_CODE_MISSING) {
        setNeedsBranchCode(true);
        return;
      }
      setError(errorMessage(generateError, "Failed to generate codes"));
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-navy">Generate registration codes</DialogTitle>
            <DialogDescription>
              New codes are available immediately. You can copy or download them after generating.
            </DialogDescription>
          </DialogHeader>
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {needsBranchCode ? (
            <InlineAlert
              tone="warning"
              title="Add a branch code first"
              action={
                onAddBranchCode ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                      onAddBranchCode();
                    }}
                  >
                    <Pencil />
                    Edit branch
                  </Button>
                ) : undefined
              }
            >
              New household codes start with the branch&apos;s code (EZW-ADA-…), and this branch has none yet.
              {onAddBranchCode ? null : " Ask an administrator to add one."}
            </InlineAlert>
          ) : null}
          <FormField label="How many?" htmlFor="code-quantity" hint="Between 1 and 500" required>
            <Input
              id="code-quantity"
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="w-40"
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isGenerating} loadingText="Generating…">
              Generate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
