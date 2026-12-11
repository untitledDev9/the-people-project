import { PLATFORM_LABELS, PostStatusPill, formatWhen } from "@/components/admin/social/shared";
import { formatNumber, pad } from "@/lib/format";
import type { SocialOverview } from "@/types/social";

export function OverviewTab({ data }: { data: SocialOverview }) {
  const connected = data.accounts.filter((a) => a.status === "connected");
  return (
    <div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Videos uploaded" value={data.totalVideos} />
        <Tile label="Waiting to publish" value={data.waiting} />
        <Tile label="Videos published" value={data.published} />
        <Tile label="Posts needing attention" value={data.failed} />
      </div>

      <div className="mt-10 grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="display text-2xl">Next up</h2>
          {data.next ? (
            <div className="mt-3 border-y border-ink/10 py-4">
              <p className="font-medium"><span className="text-stone">#{pad(data.next.number)}</span> {data.next.name}</p>
              <p className="text-sm text-stone">{formatWhen(data.next.scheduledFor)}</p>
              <ul className="mt-3 flex flex-wrap gap-3">
                {data.next.posts.filter((p) => p.status !== "cancelled").map((p) => (
                  <li key={p.id} className="flex items-center gap-1.5 text-sm">
                    {PLATFORM_LABELS[p.platform]} <PostStatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-stone">Nothing is scheduled.</p>
          )}
        </section>
        <section>
          <h2 className="display text-2xl">Connected accounts</h2>
          {connected.length ? (
            <ul className="mt-3 divide-y divide-ink/10 border-y border-ink/10">
              {connected.map((a) => (
                <li key={a.platform} className="flex justify-between gap-3 py-3 text-sm">
                  <span className="font-medium">{a.label}</span>
                  <span className="truncate text-stone">{a.displayName || a.username}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-stone">None yet. Videos wait in the queue until an account is connected.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white/50 p-5">
      <p className="eyebrow">{label}</p>
      <p className="display mt-2 text-4xl tabular-nums sm:text-5xl">{formatNumber(value)}</p>
    </div>
  );
}
