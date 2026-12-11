"use client";

import { useCallback, useEffect, useState } from "react";
import { Pager } from "@/components/admin/social/shared";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import * as social from "@/services/social";
import type { Paginated } from "@/types";
import type { UnqueuedVideo } from "@/types/social";

/** Videos that were on the site before publishing existed, or were removed from the queue. */
export function UnqueuedPicker({ onAdded }: { onAdded: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<UnqueuedVideo> | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    social.listUnqueued(page).then(setData).catch((e) => toast.error(getErrorMessage(e)));
  }, [page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function add() {
    setBusy(true);
    try {
      await social.addJobs(picked);
      toast.success(`${picked.length} added to the queue`);
      setPicked([]);
      load();
      onAdded();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!data || data.total === 0) return null;

  return (
    <div className="mb-6 rounded-xl border border-ink/10 bg-white/50 p-4">
      <button className="flex w-full items-center justify-between gap-3 text-left text-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>
          <strong>{data.total}</strong> {data.total === 1 ? "video is" : "videos are"} not in the queue
        </span>
        <span className="underline underline-offset-4">{open ? "Hide" : "Choose"}</span>
      </button>
      {open && (
        <>
          <ul className="mt-3 divide-y divide-ink/10">
            {data.items.map((v) => (
              <li key={v.id}>
                <label className="flex items-center gap-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={picked.includes(v.id)}
                    onChange={(e) => setPicked((s) => (e.target.checked ? [...s, v.id] : s.filter((x) => x !== v.id)))}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-stone">#{pad(v.number)}</span> {v.name}
                  </span>
                  {!v.eligible && <span className="text-xs text-stone">draft: waits until published</span>}
                </label>
              </li>
            ))}
          </ul>
          <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />
          <button className="btn-solid mt-4" disabled={busy || picked.length === 0} onClick={add}>
            Add {picked.length || ""} to queue
          </button>
        </>
      )}
    </div>
  );
}
