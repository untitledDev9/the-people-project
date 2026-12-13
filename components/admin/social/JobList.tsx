"use client";

import { useCallback, useEffect, useState } from "react";
import { AiBar } from "@/components/admin/social/AiBar";
import { JobCard } from "@/components/admin/social/JobCard";
import { LoadError, Pager, formatSoon, untilText } from "@/components/admin/social/shared";
import { UnqueuedPicker } from "@/components/admin/social/UnqueuedPicker";
import { EmptyState, Skeleton } from "@/components/ui/States";
import { getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import * as social from "@/services/social";
import type { Paginated } from "@/types";
import type { PublishingJob } from "@/types/social";

const PROBLEM = ["failed", "requires_reconnection", "needs_review"];
const SENDING = ["processing", "publishing"];

type Group = "sending" | "attention" | "upcoming";

function groupOf(job: PublishingJob): Group {
  const posts = job.posts.filter((p) => p.status !== "cancelled");
  if (posts.some((p) => SENDING.includes(p.status) || p.progress)) return "sending";
  if (posts.some((p) => PROBLEM.includes(p.status))) return "attention";
  return "upcoming";
}

const TITLES: Record<Group, string> = { sending: "Sending now", attention: "Needs attention", upcoming: "Up next" };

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

  const groups: Record<Group, PublishingJob[]> = { sending: [], attention: [], upcoming: [] };
  for (const job of data?.items ?? []) groups[groupOf(job)].push(job);
  // The first video that has not been released is the one the next release will take.
  const nextUp = groups.upcoming.find((j) => !j.releasedAt && !j.paused && j.scheduledFor);

  return (
    <div>
      {view === "queue" && (
        <div className="mb-6 space-y-3">
          <UnqueuedPicker onAdded={load} />
          <AiBar onDone={load} />
        </div>
      )}

      {view === "queue" && data && data.items.length > 0 && (
        <div className="mb-6 grid grid-cols-3 gap-2 text-center sm:gap-3" role="status" aria-label="Queue summary">
          <div className="rounded-xl bg-ink px-2 py-3 text-paper">
            <p className="text-2xl font-semibold leading-none">{groups.sending.length}</p>
            <p className="mt-1 text-xs text-paper/70">sending now</p>
          </div>
          <div className="rounded-xl bg-sand px-2 py-3">
            <p className="text-2xl font-semibold leading-none">{groups.upcoming.length}</p>
            <p className="mt-1 text-xs text-stone">waiting</p>
          </div>
          <div className={`rounded-xl px-2 py-3 ${groups.attention.length ? "bg-amber-200 text-amber-950" : "bg-sand"}`}>
            <p className="text-2xl font-semibold leading-none">{groups.attention.length}</p>
            <p className={`mt-1 text-xs ${groups.attention.length ? "text-amber-900" : "text-stone"}`}>need attention</p>
          </div>
          {nextUp && (
            <p className="col-span-3 mt-1 text-left text-sm text-stone">
              Next to go: <strong className="text-ink">#{pad(nextUp.number)} {nextUp.name}</strong> {formatSoon(nextUp.scheduledFor)} ({untilText(nextUp.scheduledFor)})
            </p>
          )}
        </div>
      )}

      {error && <LoadError message={error} onRetry={load} />}
      {!data ? (
        !error && (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
          </div>
        )
      ) : data.items.length === 0 ? (
        <EmptyState title={view === "queue" ? "The queue is empty." : "Nothing published yet."}>
          {view === "queue" ? "New participant videos appear here automatically." : "Posts appear here once they go out or fail."}
        </EmptyState>
      ) : (
        <>
          {view === "queue" ? (
            (Object.keys(groups) as Group[])
              .filter((g) => groups[g].length)
              .map((g) => (
                <section key={g} className="mb-8" aria-label={TITLES[g]}>
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-stone">
                    {TITLES[g]} <span className="font-normal">· {groups[g].length}</span>
                  </h2>
                  <ul className="space-y-3">
                    {groups[g].map((job) => <JobCard key={job.id} job={job} onChanged={load} />)}
                  </ul>
                </section>
              ))
          ) : (
            <ul className="space-y-3">
              {data.items.map((job) => <JobCard key={job.id} job={job} onChanged={load} />)}
            </ul>
          )}
          <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />
        </>
      )}
    </div>
  );
}
