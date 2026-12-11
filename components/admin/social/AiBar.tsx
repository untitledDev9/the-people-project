"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import * as social from "@/services/social";
import type { SocialOverview } from "@/types/social";

/** One button that writes AI captions for every video that is still waiting with a template caption. */
export function AiBar({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [ai, setAi] = useState<SocialOverview["ai"] | null>(null);
  const [starting, setStarting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setAi((await social.getOverview()).ai);
    } catch {
      /* the list below shows load problems */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // While captions are being written, check in and refresh the list as they appear.
  const running = ai?.bulk.running ?? false;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      refresh();
      onDone();
    }, 6_000);
    return () => clearInterval(t);
  }, [running, refresh, onDone]);

  if (!ai) return null;

  async function start() {
    setStarting(true);
    try {
      const { total } = await social.rewriteWaiting();
      toast.success(total ? `Writing captions for ${total} video${total === 1 ? "" : "s"}…` : "Every waiting video already has an AI or edited caption.");
      await refresh();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-ink/10 bg-white/50 px-4 py-3">
      <button className="btn-outline" onClick={start} disabled={!ai.configured || running || starting}>
        <Sparkles className="size-4" /> Write AI captions for waiting videos
      </button>
      <p className="min-w-0 flex-1 basis-60 text-sm text-stone" role="status">
        {!ai.configured
          ? "Add GROQ_API_KEY on the server to turn this on."
          : running
            ? `Writing captions… ${ai.bulk.done} of ${ai.bulk.total} done.`
            : ai.bulk.error
              ? <span className="text-red-800">Stopped: {ai.bulk.error}</span>
              : "Only plain template captions are replaced. Captions you edited yourself are never touched."}
      </p>
    </div>
  );
}
