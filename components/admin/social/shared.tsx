import type { Platform, PostStatus } from "@/types/social";

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  threads: "Threads",
};

const STATUS: Record<PostStatus, { label: string; tone: string }> = {
  pending: { label: "Waiting", tone: "border border-ink/25 text-stone" },
  queued: { label: "Queued", tone: "bg-sand text-ink" },
  processing: { label: "Processing", tone: "bg-sand text-ink" },
  publishing: { label: "Publishing", tone: "bg-sand text-ink" },
  published: { label: "Published", tone: "bg-green-800 text-white" },
  failed: { label: "Failed", tone: "bg-red-700 text-white" },
  requires_reconnection: { label: "Not connected", tone: "bg-amber-200 text-amber-950" },
  needs_review: { label: "Needs review", tone: "bg-amber-200 text-amber-950" },
  cancelled: { label: "Not selected", tone: "border border-ink/15 text-stone/70" },
};

export function PostStatusPill({ status }: { status: PostStatus }) {
  const s = STATUS[status];
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs ${s.tone}`}>{s.label}</span>;
}

/** Date and time in the viewer's own time zone. */
export function formatWhen(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function describeInterval(minutes: number) {
  if (minutes % 60) return `${minutes} minutes`;
  return minutes === 60 ? "1 hour" : `${minutes / 60} hours`;
}

export const CAPTION_LIMIT: Record<Platform, number> = { instagram: 2200, facebook: 5000, youtube: 5000, threads: 500 };

export function CaptionHint({ platform, text, name }: { platform: Platform; text: string; name?: string }) {
  // Threads counts emoji by their size in bytes.
  const length = platform === "threads" ? new TextEncoder().encode(text).length : text.length;
  const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const missingName = !!name && !flat(text).includes(flat(name));
  return (
    <p className={`mt-1 text-xs ${length > CAPTION_LIMIT[platform] ? "text-red-700" : "text-stone"}`}>
      {length} / {CAPTION_LIMIT[platform]}
      {missingName && <span className="text-amber-700"> · does not mention {name}</span>}
      {platform === "youtube" && " · the first line is the title (100 max)"}
    </p>
  );
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-between gap-3">
      <button className="btn-outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Previous</button>
      <span className="text-sm text-stone">Page {page} of {totalPages}</span>
      <button className="btn-outline" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next →</button>
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg bg-red-100 p-4 text-red-800">
      {message} <button onClick={onRetry} className="ml-2 underline">Retry</button>
    </div>
  );
}

const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** "1.2K views · 34 likes · 5 comments", leaving out numbers the platform does not give. Empty when there are none. */
export function statsText(stats: { views: number | null; likes: number | null; comments: number | null } | null | undefined) {
  if (!stats) return "";
  const parts: string[] = [];
  if (stats.views !== null) parts.push(compact(stats.views) + (stats.views === 1 ? " view" : " views"));
  if (stats.likes !== null) parts.push(compact(stats.likes) + (stats.likes === 1 ? " like" : " likes"));
  if (stats.comments !== null) parts.push(compact(stats.comments) + (stats.comments === 1 ? " comment" : " comments"));
  return parts.join(" · ");
}

/** "today 4:10pm", "tomorrow 9:00am", or the date for anything further away. */
export function formatSoon(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" ", "").toLowerCase();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(new Date().setHours(0, 0, 0, 0)).getTime()) / 86_400_000);
  if (days === 0) return `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days === -1) return `yesterday ${time}`;
  return formatWhen(iso);
}

/** "in 22 min", "in 2 h 5 min", or "now" when the moment is here or past. */
export function untilText(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "";
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (minutes <= 0) return "now";
  if (minutes < 60) return `in ${minutes} min`;
  const h = Math.floor(minutes / 60);
  return minutes % 60 ? `in ${h} h ${minutes % 60} min` : `in ${h} h`;
}
