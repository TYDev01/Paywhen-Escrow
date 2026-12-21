"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { notifyError, notifySuccess } from "@/lib/notify";
import { WorkspaceIcon } from "./workspace-icon";

export const EVIDENCE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,application/pdf";
export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
export const MAX_EVIDENCE_FILES = 10;

export interface EvidenceItem {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: "BUYER" | "SELLER" | "STAFF";
  mine: boolean;
  dataUrl: string;
}

/** Client-side check before upload; the API re-validates every file. */
export function checkEvidenceFiles(files: File[], existing = 0): string | null {
  if (existing + files.length > MAX_EVIDENCE_FILES) return `You can attach up to ${MAX_EVIDENCE_FILES} files.`;
  for (const f of files) {
    if (!EVIDENCE_ACCEPT.split(",").includes(f.type)) return `"${f.name}" isn’t a photo or PDF.`;
    if (f.size > MAX_EVIDENCE_BYTES) return `"${f.name}" is larger than 5 MB.`;
  }
  return null;
}

export function uploadEvidence(disputeId: string, files: File[]) {
  const body = new FormData();
  files.forEach((f) => body.append("files", f));
  return authedFetch<EvidenceItem[]>(`/disputes/${disputeId}/evidence`, { method: "POST", body });
}

// Browsers block navigating to data: URLs, so PDFs open from a blob URL.
function openFile(item: EvidenceItem) {
  const [, b64 = ""] = item.dataUrl.split(",");
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: item.contentType }));
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const WHO: Record<EvidenceItem["uploadedBy"], string> = { BUYER: "Buyer", SELLER: "Seller", STAFF: "Dispute team" };

/** Evidence on a dispute: thumbnails / PDF links, plus an upload button for parties while it's open. */
export function DisputeEvidence({ disputeId, canAdd }: { disputeId: string; canAdd: boolean }) {
  const [items, setItems] = useState<EvidenceItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    authedFetch<EvidenceItem[]>(`/disputes/${disputeId}/evidence`)
      .then(setItems)
      .catch(() => setError("Couldn’t load the evidence."));
  }, [disputeId]);
  useEffect(load, [load]);

  async function add(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const problem = checkEvidenceFiles(files, items?.length ?? 0);
    if (problem) return setError(problem);
    setError(null);
    setBusy(true);
    try {
      setItems(await uploadEvidence(disputeId, files));
      notifySuccess("Evidence added");
    } catch (err) {
      notifyError(err, "Couldn’t upload the files. Try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      {items === null && !error ? (
        <p className="text-sm text-fg-muted" role="status">Loading evidence…</p>
      ) : items && items.length > 0 ? (
        <ul className="flex flex-wrap gap-3">
          {items.map((e) => (
            <li key={e.id} className="w-24">
              <button type="button" onClick={() => openFile(e)} aria-label={`Open ${e.fileName}`}
                className="block size-24 overflow-hidden rounded-lg border border-border bg-surface-muted transition hover:border-fg">
                {e.contentType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.dataUrl} alt={e.fileName} className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-fg-muted">
                    <WorkspaceIcon name="doc" className="size-8" />
                  </span>
                )}
              </button>
              <p className="mt-1 truncate text-xs" title={e.fileName}>{e.fileName}</p>
              <p className="text-[0.7rem] text-fg-muted">{e.mine ? "You" : WHO[e.uploadedBy]}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">No evidence yet.</p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {canAdd && (
        <>
          <input ref={input} type="file" multiple accept={EVIDENCE_ACCEPT} className="sr-only" onChange={(e) => add(e.target.files)} />
          <Button type="button" variant="outline" size="sm" className="mt-3" disabled={busy} onClick={() => input.current?.click()}>
            <WorkspaceIcon name="plus" className="size-4" /> {busy ? "Uploading…" : "Add photos or receipts"}
          </Button>
        </>
      )}
    </div>
  );
}
