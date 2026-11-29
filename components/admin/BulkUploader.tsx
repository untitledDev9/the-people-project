"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Check, ChevronDown, ChevronUp, GripVertical, RefreshCw, Upload, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { getDuplicates, getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import { MonthYearField } from "@/components/admin/MonthYearField";
import { VideoPreview } from "@/components/admin/VideoPreview";
import { takePendingFiles } from "@/lib/pendingFiles";
import { formatRecorded } from "@/lib/videoThumb";
import { checkFile, uploadDirect, type UploadHandle } from "@/lib/upload";
import { useWindowFileDrop } from "@/lib/useFileDrop";
import * as admin from "@/services/admin";
import type { SlotInfo, UploadAsset } from "@/types";

const META_KEY = "pp:last-meta"; // shared with the single-person form
const MAX_PARALLEL = 3; // phones and mobile data do better with a few uploads at a time
const ROW_DRAG = "application/x-pp-row"; // marks a row being reordered, as opposed to files coming in

type Status = "queued" | "uploading" | "done" | "error";

interface Item {
  id: string;
  file: File;
  preview: string;
  status: Status;
  progress: number;
  asset: UploadAsset | null;
  error: string | null;
  name: string;
  consent: boolean;
  savedNumber: number | null;
  saving: boolean;
  saveError: string | null;
  duplicateOf: string | null; // name clash waiting for "different person"
  confirmedNew: boolean; // the admin said this namesake is a different person
}

/** Numbers the next `count` people will get: empty numbers first, then brand-new ones. */
function predictNumbers(count: number, slots: SlotInfo): number[] {
  const vacant = [...slots.vacant];
  let n = slots.seq !== undefined ? slots.seq + 1 : Math.max(slots.next - 1, ...slots.vacant, 0) + 1;
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(vacant.length ? vacant.shift()! : n++);
  return out;
}

/** The slots as they stand once `num` has been handed out, so the remaining rows renumber at once. */
function takeNumber(slots: SlotInfo, num: number): SlotInfo {
  const vacant = slots.vacant.filter((n) => n !== num);
  const seq = Math.max(slots.seq ?? slots.next - 1, num);
  return { vacant, seq, next: vacant[0] ?? seq + 1 };
}

/** Lists numbers compactly, e.g. "#0003, #0011 to #0014". */
function describeNumbers(numbers: number[]) {
  const runs: [number, number][] = [];
  for (const n of numbers) {
    const run = runs[runs.length - 1];
    if (run && n === run[1] + 1) run[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? `#${pad(a)}` : `#${pad(a)} to #${pad(b)}`)).join(", ");
}

const isReady = (i: Item) => i.status === "done" && Boolean(i.name.trim()) && !i.duplicateOf;

/** Why a row cannot be saved yet. */
function blockedBecause(i: Item) {
  if (i.status === "error") return "failed to upload";
  if (i.status !== "done") return "is still uploading";
  if (!i.name.trim()) return "needs a name";
  return "has a name that is already used (answer the question on that row)";
}

/** The number on a row. Type another one and press Enter to give this video that number. */
function NumberField({ value, disabled, onCommit, label }: { value: number | undefined; disabled: boolean; onCommit: (n: number) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="inline-flex items-center rounded-md bg-ink px-2 py-1 text-base font-semibold text-paper focus-within:ring-2 focus-within:ring-inset focus-within:ring-ember">
      #
      <input
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        disabled={disabled || value === undefined}
        value={draft ?? (value === undefined ? "" : pad(value))}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onBlur={() => {
          if (draft && Number(draft) !== value) onCommit(Number(draft));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") setDraft(null);
        }}
        aria-label={label}
        className="w-[5ch] bg-transparent text-paper outline-none"
      />
    </label>
  );
}

const today = () => new Date().toISOString().slice(0, 10);
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1)} MB`;
let counter = 0;

export function BulkUploader() {
  const toast = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [dateMet, setDateMet] = useState(today());
  const [location, setLocation] = useState("");
  const [eventName, setEventName] = useState("");
  const [consentAll, setConsentAll] = useState(false);
  const [slots, setSlots] = useState<SlotInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const handles = useRef(new Map<string, UploadHandle>());
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  const refreshSlots = useCallback(() => {
    admin.getSlots().then(setSlots).catch(() => {});
  }, []);

  useEffect(() => {
    refreshSlots();
    try {
      const m = JSON.parse(localStorage.getItem(META_KEY) ?? "null");
      if (m) {
        setLocation(m.location ?? "");
        setEventName(m.eventName ?? "");
      }
    } catch {
      /* ignore */
    }
  }, [refreshSlots]);

  const patch = useCallback((id: string, p: Partial<Item>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));
  }, []);

  const discard = (asset: UploadAsset | null) => {
    if (asset) admin.discardUpload("video", asset.publicId).catch(() => {});
  };

  const startUpload = useCallback(
    (item: Item) => {
      if (handles.current.has(item.id)) return; // guards against a double start in dev strict mode
      const h = uploadDirect(item.file, "video", (progress) => patch(item.id, { progress }));
      handles.current.set(item.id, h);
      patch(item.id, { status: "uploading", progress: 0, error: null });
      h.promise
        .then((asset) => {
          if (handles.current.get(item.id) !== h) return discard(asset); // removed while uploading
          handles.current.delete(item.id);
          patch(item.id, { status: "done", asset, progress: 100 });
        })
        .catch((err) => {
          if (handles.current.get(item.id) !== h) return;
          handles.current.delete(item.id);
          if (err?.cancelled) return;
          patch(item.id, { status: "error", error: err?.message ?? "Upload failed." });
        });
    },
    [patch],
  );

  // Upload queue: keep up to MAX_PARALLEL running.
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

  // Leaving the page: stop everything and remove uploads that were never saved.
  useEffect(
    () => () => {
      handles.current.forEach((h) => h.cancel());
      handles.current.clear();
      for (const i of itemsRef.current) {
        URL.revokeObjectURL(i.preview);
        if (i.savedNumber === null) discard(i.asset);
      }
    },
    [],
  );

  function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    const rejected: string[] = [];
    const fresh: Item[] = [];
    for (const file of Array.from(list)) {
      const problem = checkFile(file, "video");
      if (problem) {
        rejected.push(`${file.name}: ${problem}`);
        continue;
      }
      fresh.push({
        id: `b${++counter}`,
        file,
        preview: URL.createObjectURL(file),
        status: "queued",
        progress: 0,
        asset: null,
        error: null,
        name: "",
        consent: consentAll,
        savedNumber: null,
        saving: false,
        saveError: null,
        duplicateOf: null,
        confirmedNew: false,
      });
    }
    if (rejected.length) toast.error(rejected.slice(0, 3).join(" · ") + (rejected.length > 3 ? ` (+${rejected.length - 3} more)` : ""));
    if (fresh.length) setItems((prev) => [...prev, ...fresh]);
  }

  const draggingFiles = useWindowFileDrop(addFiles);

  // Videos picked in the single add form arrive here.
  useEffect(() => {
    const handed = takePendingFiles();
    if (handed.length) addFiles(handed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function remove(id: string) {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it) return;
    handles.current.get(id)?.cancel();
    handles.current.delete(id);
    URL.revokeObjectURL(it.preview);
    if (it.savedNumber === null) discard(it.asset);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  /** Swap with the neighbouring unsaved row, which changes who gets which number. */
  function move(id: string, dir: -1 | 1) {
    setItems((prev) => {
      const open = prev.map((it, i) => (it.savedNumber === null ? i : -1)).filter((i) => i >= 0);
      const pos = open.findIndex((i) => prev[i].id === id);
      const target = pos + dir;
      if (pos < 0 || target < 0 || target >= open.length) return prev;
      const next = [...prev];
      [next[open[pos]], next[open[target]]] = [next[open[target]], next[open[pos]]];
      return next;
    });
  }

  /** Drop one unsaved row onto another: it takes that place and the rows between shift along. */
  function moveTo(id: string, targetId: string) {
    setItems((prev) => {
      const open = prev.filter((i) => i.savedNumber === null);
      const from = open.findIndex((i) => i.id === id);
      const to = open.findIndex((i) => i.id === targetId);
      if (from < 0 || to < 0 || from === to) return prev;
      open.splice(to, 0, ...open.splice(from, 1));
      let n = 0;
      return prev.map((i) => (i.savedNumber === null ? open[n++] : i));
    });
  }

  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };

  const rowDropProps = (id: string) => ({
    onDragOver(e: DragEvent) {
      if (saving || !e.dataTransfer.types.includes(ROW_DRAG)) return;
      e.preventDefault();
      setOverId(id);
    },
    onDrop(e: DragEvent) {
      const from = e.dataTransfer.getData(ROW_DRAG);
      if (saving || !from) return;
      e.preventDefault();
      moveTo(from, id);
      endDrag();
    },
  });

  /** Give a video the typed number by trading places with the video that holds it. */
  function setNumber(id: string, wanted: number) {
    if (!slots) return;
    const from = pending.findIndex((p) => p.id === id);
    const to = planned.indexOf(wanted);
    if (from < 0) return;
    if (to < 0) {
      const taken = wanted < 1 || (wanted <= (slots.seq ?? slots.next - 1) && !slots.vacant.includes(wanted));
      const why = taken ? `#${pad(wanted)} is already taken.` : `#${pad(wanted)} would leave a gap.`;
      toast.error(`${why} You can use ${describeNumbers(planned)}.`);
      return;
    }
    const other = pending[to].id;
    setItems((prev) => {
      const i = prev.findIndex((p) => p.id === id);
      const j = prev.findIndex((p) => p.id === other);
      if (i < 0 || j < 0) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    toast.success(`Now #${pad(wanted)}. The video that had it is now #${pad(planned[from])}.`);
    // The row may have jumped off screen, so bring it back into view.
    setTimeout(() => document.getElementById(`row-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
  }

  /** Re-read the numbers from the server, then ask for confirmation. */
  async function reviewNumbers() {
    try {
      setSlots(await admin.getSlots());
    } catch {
      /* keep the numbers we already have */
    }
    setConfirmOpen(true);
  }

  function retry(id: string) {
    handles.current.delete(id);
    patch(id, { status: "queued", error: null, progress: 0 });
  }

  function setConsentForAll(v: boolean) {
    setConsentAll(v);
    setItems((prev) => prev.map((i) => (i.savedNumber === null ? { ...i, consent: v } : i)));
  }

  /** Save one row. Returns true when it was created. */
  async function saveOne(id: string, participantNumber: number | undefined): Promise<boolean> {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it || !it.asset || !it.name.trim() || it.savedNumber !== null) return false;
    patch(id, { saving: true, saveError: null, duplicateOf: null });
    try {
      const created = await admin.createParticipant({
        displayName: it.name.trim(),
        biography: "",
        quote: "",
        dateMet,
        eventName: eventName.trim(),
        location: location.trim(),
        consentConfirmed: it.consent,
        isPublished: it.consent,
        confirmNew: it.confirmedNew,
        participantNumber,
        removePortrait: false,
        removeVideo: false,
        portraitAsset: null,
        videoAsset: it.asset,
      });
      patch(id, { saving: false, savedNumber: created.number });
      setSlots((s) => s && takeNumber(s, created.number));
      return true;
    } catch (err) {
      const dupes = getDuplicates(err);
      if (dupes) patch(id, { saving: false, duplicateOf: dupes.map((d) => `#${pad(d.number)}`).join(", ") });
      else patch(id, { saving: false, saveError: getErrorMessage(err) });
      return false;
    }
  }

  async function saveAll(batch: { id: string; number: number | undefined }[]) {
    setSaving(true);
    // One at a time, in number order. Stop at the first failure so no number gets skipped.
    let saved = 0;
    for (const row of batch) {
      if (!(await saveOne(row.id, row.number))) break;
      saved++;
    }
    try {
      localStorage.setItem(META_KEY, JSON.stringify({ location: location.trim(), eventName: eventName.trim() }));
    } catch {
      /* private mode */
    }
    setSaving(false);
    refreshSlots();
    if (saved) toast.success(`Saved ${saved} ${saved === 1 ? "person" : "people"}`);
    if (saved < batch.length) toast.error(`Stopped with ${batch.length - saved} not saved, so no number is skipped. Check the marked video, then save again.`);
  }

  const pending = items.filter((i) => i.savedNumber === null);
  const uploadingCount = pending.filter((i) => i.status === "uploading" || i.status === "queued").length;
  const savedItems = items.filter((i) => i.savedNumber !== null);
  // Every row shows a number straight away, from its place in the list.
  const planned = slots ? predictNumbers(pending.length, slots) : [];
  const plannedFor = (id: string): number | undefined => planned[pending.findIndex((p) => p.id === id)];
  // Saving runs down the list and stops at the first row that is not ready, so no number is skipped.
  const blockedAt = pending.findIndex((i) => !isReady(i));
  const saveable = blockedAt < 0 ? pending : pending.slice(0, blockedAt);
  const blocker = blockedAt < 0 ? null : pending[blockedAt];
  const waiting = pending.filter(isReady).length - saveable.length;
  const blockerText = blocker
    ? `${planned[blockedAt] !== undefined ? `#${pad(planned[blockedAt])}` : "A video"} ${blockedBecause(blocker)}.`
    : "";

  return (
    <div className="max-w-3xl">
      <p className="eyebrow">Bulk add</p>
      <h1 className="display mt-2 text-4xl sm:text-5xl">Add many at once</h1>
      <p className="mt-3 text-sm text-stone">
        Drag in or pick as many videos as you like. They upload in the background, a few at a time. Give each one a name, then save them all.
        {slots && <> The next number is <strong className="text-ink">#{pad(slots.next)}</strong>{slots.vacant.length ? " (empty numbers are filled first)" : ""}. Each video shows the number it will get. Type over a number to change it, or drag rows and use the arrows. Numbers are never repeated or skipped, and you confirm them before anything is saved.</>}
      </p>

      {draggingFiles && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-6" aria-hidden>
          <p className="rounded-xl border-2 border-dashed border-paper px-10 py-8 text-center text-xl font-medium text-paper">Drop your videos to add them</p>
        </div>
      )}

      <label className="mt-8 flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-ink/30 bg-white/40 px-6 py-10 text-center hover:bg-white/70">
        <Upload className="size-8 text-stone" aria-hidden />
        <span className="btn-solid pointer-events-none !px-6">Choose videos</span>
        <span className="text-sm text-stone">Or drag and drop them anywhere on this page. Each can be up to 100 MB.</span>
        <input type="file" accept="video/*" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} className="sr-only" />
      </label>

      <fieldset className="mt-6 grid gap-4 rounded-xl border border-ink/15 p-4 sm:grid-cols-3 sm:p-5">
        <legend className="eyebrow px-2">Applies to everyone in this batch</legend>
        <div>
          <span className="label">Month met</span>
          <MonthYearField value={dateMet} onChange={setDateMet} />
        </div>
        <div>
          <span className="label">Location</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} className="field" />
        </div>
        <div>
          <span className="label">Event</span>
          <input value={eventName} onChange={(e) => setEventName(e.target.value)} maxLength={120} className="field" />
        </div>
        <label className="flex items-start gap-3 sm:col-span-3">
          <input type="checkbox" checked={consentAll} onChange={(e) => setConsentForAll(e.target.checked)} className="mt-1 size-5" />
          <span className="text-sm leading-relaxed">
            <strong>Everyone here gave consent and can be published.</strong> You can still untick a single person below. People without
            consent are saved as private drafts.
          </span>
        </label>
      </fieldset>

      {items.length > 0 && (
        <ul className="mt-8 space-y-4">
          {pending.map((it, idx) => (
            <li
              key={it.id}
              id={`row-${it.id}`}
              {...rowDropProps(it.id)}
              className={`rounded-xl border p-4 ${overId === it.id && dragId !== it.id ? "border-ember bg-ember/10" : "border-ink/15 bg-white/50"} ${dragId === it.id ? "opacity-50" : ""}`}
            >
              <div className="flex gap-3 sm:gap-4">
                <span
                  draggable={!saving}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(ROW_DRAG, it.id);
                    e.dataTransfer.effectAllowed = "move";
                    const row = e.currentTarget.closest("li");
                    if (row) e.dataTransfer.setDragImage(row, 20, 20);
                    setDragId(it.id);
                  }}
                  onDragEnd={endDrag}
                  title="Drag to change the number"
                  aria-hidden
                  className="-ml-2 hidden shrink-0 cursor-grab items-center self-stretch text-stone hover:text-ink active:cursor-grabbing sm:flex"
                >
                  <GripVertical className="size-5" />
                </span>
                <VideoPreview src={it.preview} uploadedUrl={it.asset?.url} className="w-20 self-start sm:w-28" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">
                      <span className="mb-1.5 block">
                        <NumberField
                          value={plannedFor(it.id)}
                          disabled={saving}
                          onCommit={(n) => setNumber(it.id, n)}
                          label={`Number for ${it.file.name}`}
                        />
                        {!it.name.trim() && <span className="ml-2 rounded bg-sand px-1.5 py-0.5 text-xs font-normal text-stone">needs name</span>}
                      </span>
                      {it.file.name}{" "}
                      <span className="font-normal text-stone">· {mb(it.file.size)}</span>
                      {formatRecorded(it.file) && <span className="block text-xs font-normal text-stone">Recorded {formatRecorded(it.file)}</span>}
                    </p>
                    <div className="-mr-1 -mt-1 flex shrink-0 items-center">
                      <button type="button" onClick={() => move(it.id, -1)} disabled={saving || idx === 0} aria-label="Move up (earlier number)" className="flex size-9 items-center justify-center rounded-lg text-stone hover:bg-sand hover:text-ink disabled:opacity-30">
                        <ChevronUp className="size-4" />
                      </button>
                      <button type="button" onClick={() => move(it.id, 1)} disabled={saving || idx === pending.length - 1} aria-label="Move down (later number)" className="flex size-9 items-center justify-center rounded-lg text-stone hover:bg-sand hover:text-ink disabled:opacity-30">
                        <ChevronDown className="size-4" />
                      </button>
                    </div>
                    <button type="button" onClick={() => remove(it.id)} aria-label={`Remove ${it.file.name}`} className="-mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-stone hover:bg-sand hover:text-ink">
                      <X className="size-4" />
                    </button>
                  </div>

                  {it.status === "queued" && <p className="mt-2 text-sm text-stone">Waiting to upload…</p>}
                  {it.status === "uploading" && (
                    <div className="mt-2" role="status" aria-live="polite">
                      <div className="h-2 overflow-hidden rounded-full bg-ink/10">
                        <div className="h-full rounded-full bg-ember transition-[width]" style={{ width: `${it.progress}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-stone">Uploading… {it.progress}%</p>
                    </div>
                  )}
                  {it.status === "done" && (
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-green-800"><Check className="size-4" /> Uploaded</p>
                  )}
                  {it.status === "error" && (
                    <div role="alert" className="mt-2">
                      <p className="text-sm text-red-700">{it.error}</p>
                      <button type="button" onClick={() => retry(it.id)} className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4">
                        <RefreshCw className="size-3.5" /> Try again
                      </button>
                    </div>
                  )}

                  <input
                    value={it.name}
                    onChange={(e) => patch(it.id, { name: e.target.value, duplicateOf: null, confirmedNew: false })}
                    maxLength={80}
                    autoComplete="off"
                    placeholder="Display name *"
                    aria-label={`Display name for ${it.file.name}`}
                    className="field mt-3"
                  />
                  <label className="mt-3 flex items-center gap-3">
                    <input type="checkbox" checked={it.consent} onChange={(e) => patch(it.id, { consent: e.target.checked })} className="size-5" />
                    <span className="text-sm">Consent given (publish)</span>
                  </label>

                  {it.duplicateOf && (
                    <div role="alert" className="mt-3 rounded-lg bg-sand/70 p-3 text-sm">
                      Someone named <strong>{it.name.trim()}</strong> is already in the project ({it.duplicateOf}).
                      <div className="mt-2 flex flex-wrap gap-3">
                        <button type="button" onClick={() => patch(it.id, { duplicateOf: null, confirmedNew: true })} className="font-medium underline underline-offset-4">
                          A different person, keep
                        </button>
                        <button type="button" onClick={() => patch(it.id, { duplicateOf: null, name: "" })} className="text-stone underline underline-offset-4">
                          Change the name
                        </button>
                      </div>
                    </div>
                  )}
                  {it.saveError && <p role="alert" className="mt-3 text-sm text-red-700">{it.saveError}</p>}
                  {it.saving && <p className="mt-3 text-sm text-stone">Saving…</p>}
                </div>
              </div>
            </li>
          ))}

          {savedItems.length > 0 && (
            <li className="rounded-xl bg-green-50 p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-green-900"><Check className="size-4" /> Saved this session</p>
              <ul className="mt-2 space-y-1 text-sm text-green-900">
                {savedItems.map((s) => (
                  <li key={s.id}>#{pad(s.savedNumber!)} {s.name.trim()}{s.consent ? " · published" : " · draft"}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  savedItems.forEach((s) => URL.revokeObjectURL(s.preview));
                  setItems((prev) => prev.filter((i) => i.savedNumber === null));
                }}
                className="mt-3 text-sm underline underline-offset-4"
              >
                Clear this list
              </button>
            </li>
          )}
        </ul>
      )}

      <div className="sticky bottom-0 z-10 -mx-5 mt-8 border-t border-ink/10 bg-paper/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button type="button" onClick={reviewNumbers} disabled={saving || saveable.length === 0} className="btn-solid">
            {saving ? "Saving…" : saveable.length ? `Review & save ${saveable.length}` : "Save"}
          </button>
          <Link href="/sharp/participants" className="btn-outline">Done</Link>
          {pending.length > 0 && (
            <p className="text-sm text-stone sm:ml-2">
              {uploadingCount > 0 ? `${uploadingCount} still uploading. Keep this page open. ` : ""}
              {blocker && !saving ? `${blockerText} Videos from there down wait, so no number is skipped.` : ""}
            </p>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm the numbers"
        confirmLabel={`Confirm & save ${saveable.length}`}
        busy={saving}
        onConfirm={() => {
          setConfirmOpen(false);
          saveAll(saveable.map((r, i) => ({ id: r.id, number: planned[i] })));
        }}
        onCancel={() => setConfirmOpen(false)}
      >
        <p>These people will be saved in this order with these numbers. Numbers never change afterwards.</p>
        {waiting > 0 && (
          <p role="alert" className="mt-3 rounded-lg bg-ember/15 px-3 py-2 text-ink">
            {waiting} ready {waiting === 1 ? "video is" : "videos are"} not included because {blockerText} To include more, cancel and finish that one, remove it, or give it a later number.
          </p>
        )}
        <ul className="mt-4 max-h-64 space-y-1.5 overflow-y-auto">
          {saveable.map((r, i) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-sand/60 px-3 py-2 text-ink">
              <span className="min-w-0 truncate">
                <strong>#{planned[i] !== undefined ? pad(planned[i]) : "?"}</strong> {r.name.trim()}
              </span>
              <span className="shrink-0 text-xs text-stone">{r.consent ? "published" : "draft"}</span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  );
}
