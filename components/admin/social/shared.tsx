import type { Platform, PostStatus } from "@/types/social";

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  x: "X",
};

const STATUS: Record<PostStatus, { label: string; tone: string }> = {
  pending: { label: "Pending", tone: "border border-ink/25 text-stone" },
  queued: { label: "Queued", tone: "bg-sand text-ink" },
  processing: { label: "Processing", tone: "bg-sand text-ink" },
  publishing: { label: "Publishing", tone: "bg-sand text-ink" },
  published: { label: "Published", tone: "bg-green-800 text-white" },
  failed: { label: "Failed", tone: "bg-red-700 text-white" },
  requires_reconnection: { label: "Requires reconnection", tone: "bg-amber-200 text-amber-950" },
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

/** Mirrors the server's counting: most emoji count as two on X, and a link as 23. */
export function captionLength(platform: Platform, text: string) {
  if (platform !== "x") return text.length;
  const withLinks = text.replace(/https?:\/\/\S+/g, "x".repeat(23));
  let length = 0;
  for (const { segment } of new Intl.Segmenter().segment(withLinks)) {
    const code = segment.codePointAt(0)!;
    const light =
      code <= 4351 || (code >= 8192 && code <= 8205) || (code >= 8208 && code <= 8223) || (code >= 8242 && code <= 8247);
    length += light && !/\p{Extended_Pictographic}/u.test(segment) ? 1 : 2;
  }
  return length;
}

export const CAPTION_LIMIT: Record<Platform, number> = { instagram: 2200, facebook: 5000, youtube: 5000, x: 280 };

export function CaptionHint({ platform, text, name }: { platform: Platform; text: string; name?: string }) {
  const length = captionLength(platform, text);
  const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const missingName = !!name && !flat(text).includes(flat(name));
  return (
    <p className={`mt-1 text-xs ${length > CAPTION_LIMIT[platform] ? "text-red-700" : "text-stone"}`}>
      {length} / {CAPTION_LIMIT[platform]}
      {missingName && <span className="text-amber-700"> · does not mention {name}</span>}
      {platform === "youtube" && " · the first line is the title (100 max)"}
      {platform === "x" && /https?:\/\//.test(text) && " · a link makes X charge about 13 times more per post"}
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
