"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { formatWhen } from "@/components/admin/social/shared";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import * as social from "@/services/social";
import type { Playbook as PlaybookData } from "@/types/social";

const CONFIDENCE = {
  low: "Early guesses",
  medium: "Some evidence",
  high: "Well supported",
} as const;

/** What the AI has learned so far, in plain words, with a button to study again now. */
export function Playbook({
  playbook,
  onRefreshed,
  disabled,
}: {
  playbook: PlaybookData | null;
  onRefreshed: (p: PlaybookData | null) => void;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setBusy(true);
    try {
      const fresh = await social.refreshPlaybook();
      onRefreshed(fresh);
      toast.success(fresh ? "The AI has studied the latest results" : "Nothing to learn from yet. Results appear a day after videos go out.");
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-ink/10 bg-white/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-medium">What the AI has learned</h3>
          {playbook && (
            <p className="text-xs text-stone">
              {CONFIDENCE[playbook.confidence]} · from {playbook.ownCount} of your results and {playbook.outsideCount} similar videos · {formatWhen(playbook.updatedAt)}
            </p>
          )}
        </div>
        <button type="button" className="btn-outline" onClick={refresh} disabled={busy || disabled}>
          <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} /> {busy ? "Studying…" : "Study now"}
        </button>
      </div>
      {!playbook ? (
        <p className="mt-3 text-sm text-stone">
          Nothing yet. It learns from your videos&apos; views, likes and comments a day after they go out, and from similar videos on YouTube.
        </p>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          <p>{playbook.summary}</p>
          {playbook.rules.length > 0 && (
            <div>
              <p className="label">Doing more of</p>
              <ul className="list-disc space-y-0.5 pl-5">{playbook.rules.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
          {playbook.avoid.length > 0 && (
            <div>
              <p className="label">Doing less of</p>
              <ul className="list-disc space-y-0.5 pl-5">{playbook.avoid.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
          {playbook.confidence === "low" && (
            <p className="text-xs text-stone">
              There are not many results yet, so treat these as early guesses. They firm up as more videos collect views.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
