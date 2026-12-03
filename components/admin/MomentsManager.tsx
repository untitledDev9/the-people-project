"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { VideoPreview } from "@/components/admin/VideoPreview";
import { MomentMedia } from "@/components/MomentMedia";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { checkFile, uploadDirect, type MediaKind, type UploadHandle } from "@/lib/upload";
import { useWindowFileDrop } from "@/lib/useFileDrop";
import * as admin from "@/services/admin";
import type { AdminMoment, Paginated, UploadAsset } from "@/types";

const MAX_PARALLEL = 3;

interface Item {
  id: string;
  file: File;
  kind: MediaKind;
  preview: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  asset: UploadAsset | null;
  error: string | null;
  caption: string;
}

let counter = 0;

export function MomentsManager() {
  const toast = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [consent, setConsent] = useState(false);
  const [posting, setPosting] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<AdminMoment> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminMoment | null>(null);
  const [toPublish, setToPublish] = useState<AdminMoment | null>(null);
  const [busy, setBusy] = useState(false);

  const handles = useRef(new Map<string, UploadHandle>());
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await admin.listMoments(page);
      // Deleting the last item on a page leaves it empty: step back.
      if (!res.items.length && page > 1) setPage(page - 1);
      else setData(res);
    } catch (e) {
      setLoadError(getErrorMessage(e));
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const patch = useCallback((id: string, p: Partial<Item>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));
  }, []);

  const discard = (item: Item) => {
    if (item.asset) admin.discardUpload(item.kind, item.asset.publicId).catch(() => {}); // refused if already posted
  };

  const startUpload = useCallback(
    (item: Item) => {
      if (handles.current.has(item.id)) return;
      const h = uploadDirect(item.file, item.kind, (progress) => patch(item.id, { progress }));
      handles.current.set(item.id, h);
      patch(item.id, { status: "uploading", progress: 0, error: null });
      h.promise
        .then((asset) => {
          if (handles.current.get(item.id) !== h) return discard({ ...item, asset }); // removed meanwhile
          handles.current.delete(item.id);
          patch(item.id, { status: "done", asset, progress: 100 });
        })
        .catch((err) => {
          if (handles.current.get(item.id) !== h) return;
          handles.current.delete(item.id);
          if (!err?.cancelled) patch(item.id, { status: "error", error: err?.message ?? "Upload failed." });
        });
    },
    [patch],
  );

  useEffect(() => {
    let free = MAX_PARALLEL - items.filter((i) => i.status === "uploading").length;
    for (const it of items) {
      if (free <= 0) break;
      if (it.status === "queued") {
        startUpload(it);
        free--;
      }
    }
  }, [items, startUpload]);

  // Leaving the page: stop uploads and remove files that were never posted.
  useEffect(
    () => () => {
      handles.current.forEach((h) => h.cancel());
      handles.current.clear();
      for (const i of itemsRef.current) {
        URL.revokeObjectURL(i.preview);
        discard(i);
      }
    },
    [],
  );

  function addFiles(list: FileList | File[] | null) {
    const fresh: Item[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(list ?? [])) {
      const kind: MediaKind = file.type.startsWith("image/") ? "image" : "video";
      const problem = checkFile(file, kind);
      if (problem) rejected.push(`${file.name}: ${problem}`);
      else fresh.push({ id: `m${++counter}`, file, kind, preview: URL.createObjectURL(file), status: "queued", progress: 0, asset: null, error: null, caption: "" });
    }
    if (rejected.length) toast.error(rejected.slice(0, 3).join(" · "));
    if (fresh.length) setItems((prev) => [...prev, ...fresh]);
  }

  const dragging = useWindowFileDrop(addFiles);

  function remove(item: Item) {
    handles.current.get(item.id)?.cancel();
    handles.current.delete(item.id);
    URL.revokeObjectURL(item.preview);
    discard(item);
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  }

  const ready = items.filter((i) => i.status === "done");

  async function postAll() {
    setPosting(true);
    let posted = 0;
    // Newest shows first on the site, so post from the bottom up to keep the order seen here.
    for (const it of [...ready].reverse()) {
      try {
        await admin.createMoment({ kind: it.kind, asset: it.asset!, caption: it.caption.trim(), consentConfirmed: consent, isPublished: consent });
        posted++;
        URL.revokeObjectURL(it.preview);
        setItems((prev) => prev.filter((i) => i.id !== it.id));
      } catch (e) {
        patch(it.id, { error: getErrorMessage(e) });
      }
    }
    setPosting(false);
    if (posted) {
      toast.success(consent ? `Posted ${posted}` : `Saved ${posted} as ${posted === 1 ? "a draft" : "drafts"}`);
      if (page === 1) load();
      else setPage(1);
    }
    if (posted < ready.length) toast.error("Some could not be posted. Check the marked ones.");
  }

  async function change(id: string, body: Parameters<typeof admin.updateMoment>[1], message: string) {
    setBusy(true);
    try {
      await admin.updateMoment(id, body);
      toast.success(message);
      setToPublish(null);
      await load();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function togglePublish(m: AdminMoment) {
    if (!m.isPublished && !m.consentConfirmed) setToPublish(m);
    else change(m.id, { isPublished: !m.isPublished }, m.isPublished ? "Hidden from the site" : "Published");
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await admin.deleteMoment(toDelete.id);
      toast.success("Deleted");
      setToDelete(null);
      await load();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl">
      <p className="eyebrow">Behind the scenes</p>
      <h1 className="display mt-2 text-4xl sm:text-5xl">Moments</h1>
      <p className="mt-3 text-sm text-stone">Short clips and photos from around the journey. They do not take a number.</p>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-6" aria-hidden>
          <p className="rounded-xl border-2 border-dashed border-paper px-10 py-8 text-center text-xl font-medium text-paper">Drop your clips to add them</p>
        </div>
      )}

      <label className="mt-8 flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-ink/30 bg-white/40 px-6 py-10 text-center hover:bg-white/70">
        <Upload className="size-8 text-stone" aria-hidden />
        <span className="btn-solid pointer-events-none">Choose clips or photos</span>
        <span className="text-sm text-stone">Or drag and drop them anywhere on this page. Videos up to 100 MB, photos up to 10 MB.</span>
        <input type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} className="sr-only" />
      </label>

      {items.length > 0 && (
        <section className="mt-6" aria-label="Ready to post">
          <ul className="space-y-4">
            {items.map((it) => (
              <li key={it.id} className="flex gap-4 rounded-xl border border-ink/15 bg-white/50 p-4">
                {it.kind === "video" ? (
                  <VideoPreview src={it.preview} uploadedUrl={it.asset?.url} className="w-24 self-start sm:w-28" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.preview} alt="" className="aspect-[3/4] w-24 shrink-0 self-start rounded-lg object-cover sm:w-28" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium">{it.file.name}</p>
                    <button type="button" onClick={() => remove(it)} disabled={posting} aria-label={`Remove ${it.file.name}`} className="-mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-stone hover:bg-sand hover:text-ink disabled:opacity-30">
                      <X className="size-4" />
                    </button>
                  </div>
                  <textarea value={it.caption} onChange={(e) => patch(it.id, { caption: e.target.value })} maxLength={300} rows={2} placeholder="Caption (optional): what was happening?" aria-label={`Caption for ${it.file.name}`} className="field mt-2" />
                  {it.status === "queued" && <p className="mt-2 text-sm text-stone">Waiting to upload…</p>}
                  {it.status === "uploading" && (
                    <div className="mt-2" role="status">
                      <div className="h-2 overflow-hidden rounded-full bg-ink/10">
                        <div className="h-full rounded-full bg-ember transition-[width]" style={{ width: `${it.progress}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-stone">Uploading… {it.progress}%</p>
                    </div>
                  )}
                  {it.status === "done" && !it.error && <p className="mt-2 text-sm text-green-800">Uploaded</p>}
                  {it.error && <p role="alert" className="mt-2 text-sm text-red-700">{it.error}</p>}
                  {it.status === "error" && (
                    <button type="button" onClick={() => patch(it.id, { status: "queued", error: null })} className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4">
                      <RefreshCw className="size-3.5" /> Try again
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <label className="mt-4 flex items-start gap-3 rounded-xl border border-ink/15 p-4">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5" />
            <span className="text-sm leading-relaxed">
              <strong>Everyone shown in these agreed to be shared.</strong> Leave unticked to save them as private drafts.
            </span>
          </label>
          <button type="button" onClick={postAll} disabled={posting || ready.length === 0} className="btn-solid mt-4">
            {posting ? "Posting…" : ready.length === 0 ? "Uploading…" : consent ? `Post ${ready.length}` : `Save ${ready.length} as draft${ready.length === 1 ? "" : "s"}`}
          </button>
        </section>
      )}

      <h2 className="display mt-14 text-3xl">Your moments</h2>
      <div className="mt-6">
        {loadError ? (
          <div role="alert" className="rounded-lg bg-red-100 p-4 text-red-800">
            {loadError} <button onClick={load} className="ml-2 underline">Retry</button>
          </div>
        ) : !data ? (
          <Skeleton className="h-64" />
        ) : data.items.length === 0 ? (
          <EmptyState title="Nothing posted yet.">Add your first clip above.</EmptyState>
        ) : (
          <>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((m) => (
                <li key={m.id} className="rounded-xl border border-ink/15 bg-white/50 p-3">
                  <MomentMedia moment={m} className="w-full rounded-lg" />
                  <textarea
                    // Remount when the saved caption changes so the box shows what is stored.
                    key={m.caption}
                    defaultValue={m.caption}
                    onBlur={(e) => e.target.value.trim() !== m.caption && change(m.id, { caption: e.target.value.trim() }, "Caption saved")}
                    maxLength={300}
                    rows={2}
                    placeholder="Add a caption"
                    aria-label="Caption"
                    className="field mt-3 !text-sm"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <StatusBadge published={m.isPublished} />
                      <span className="text-xs text-stone">{formatDate(m.createdAt, "short")}</span>
                    </span>
                    <span className="flex">
                      <button type="button" onClick={() => togglePublish(m)} disabled={busy} aria-label={m.isPublished ? "Unpublish" : "Publish"} title={m.isPublished ? "Unpublish" : "Publish"} className="flex size-10 items-center justify-center rounded-lg hover:bg-sand">
                        {m.isPublished ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                      <button type="button" onClick={() => setToDelete(m)} disabled={busy} aria-label="Delete" title="Delete" className="flex size-10 items-center justify-center rounded-lg hover:bg-sand">
                        <Trash2 className="size-4 text-red-700" />
                      </button>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            {data.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-between">
                <button className="btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Newer</button>
                <span className="text-sm text-stone">Page {data.page} of {data.totalPages}</span>
                <button className="btn-outline" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Older →</button>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(toPublish)}
        title="Publish this moment?"
        confirmLabel="Yes, they agreed"
        busy={busy}
        onConfirm={() => toPublish && change(toPublish.id, { consentConfirmed: true, isPublished: true }, "Published")}
        onCancel={() => setToPublish(null)}
      >
        Confirm that everyone shown in it agreed to be shared publicly.
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this moment?"
        confirmLabel="Delete permanently"
        destructive
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      >
        The file is permanently removed. To just hide it from the site, unpublish instead.
      </ConfirmDialog>
    </div>
  );
}
