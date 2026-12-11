"use client";

import { useCallback, useEffect, useState } from "react";
import { AiBar } from "@/components/admin/social/AiBar";
import { JobCard } from "@/components/admin/social/JobCard";
import { LoadError, Pager } from "@/components/admin/social/shared";
import { UnqueuedPicker } from "@/components/admin/social/UnqueuedPicker";
import { EmptyState, Skeleton } from "@/components/ui/States";
import { getErrorMessage } from "@/lib/api";
import * as social from "@/services/social";
import type { Paginated } from "@/types";
import type { PublishingJob } from "@/types/social";

export function JobList({ view }: { view: "queue" | "history" }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<PublishingJob> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await social.listJobs(view, page));
      setError(null);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }, [view, page]);

  // Statuses change on the server, so keep them current while the tab is open. Faster while a video is uploading.
  const active = Boolean(data?.items.some((j) => j.posts.some((p) => p.progress || p.status === "processing" || p.status === "publishing")));
  useEffect(() => {
    load();
    const t = setInterval(load, active ? 4_000 : 20_000);
    return () => clearInterval(t);
  }, [load, active]);

  return (
    <div>
      {view === "queue" && <UnqueuedPicker onAdded={load} />}
      {view === "queue" && <AiBar onDone={load} />}
      {error && <LoadError message={error} onRetry={load} />}
      {!data ? (
        !error && (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}
          </div>
        )
      ) : data.items.length === 0 ? (
        <EmptyState title={view === "queue" ? "The queue is empty." : "Nothing published yet."}>
          {view === "queue" ? "New participant videos appear here automatically." : "Posts appear here once they go out or fail."}
        </EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-ink/10 border-y border-ink/10">
            {data.items.map((job) => <JobCard key={job.id} job={job} onChanged={load} />)}
          </ul>
          <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />
        </>
      )}
    </div>
  );
}
