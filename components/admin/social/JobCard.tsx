"use client";

import { useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Clock, ExternalLink, ListPlus, MoreHorizontal, Pause, Pencil, Play, RefreshCw, Send, Sparkles, X } from "lucide-react";
import { CaptionHint, PLATFORM_LABELS, PostStatusPill, formatWhen, statsText } from "@/components/admin/social/shared";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import { optimize, videoPoster } from "@/lib/media";
import * as social from "@/services/social";
import { PLATFORMS, type Platform, type PublishingJob, type SocialPost } from "@/types/social";

type Panel = "none" | "captions" | "schedule";
type Run = (work: () => Promise<unknown>, done: string) => void;

const link = "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm hover:bg-sand disabled:opacity-50";

export function JobCard({ job, onChanged }: { job: PublishingJob; onChanged: () => void }) {
  const toast = useToast();
  const [panel, setPanel] = useState<Panel>("none");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"publish" | "remove" | null>(null);
  const [when, setWhen] = useState("");
  const [captions, setCaptions] = useState<Partial<Record<Platform, string>>>({});
  const [selected, setSelected] = useState<Platform[]>([]);
  const [writing, setWriting] = useState(false);
  const [more, setMore] = useState(false);

  const active = job.posts.filter((p) => p.status !== "cancelled");
  const open = active.some((p) => p.status !== "published");
  const thumb = optimize(job.portraitUrl, 160) ?? videoPoster(job.videoUrl, 160);
  const unsent = active.filter((p) => ["pending", "queued", "processing"].includes(p.status));

  // A video folds into one line as soon as it has gone out somewhere and nothing is being sent right now.
  // Platforms that are still waiting, or that had a problem, are shown on that line instead of keeping the card open.
  const published = active.filter((p) => p.status === "published");
  const problems = active.filter((p) => ["failed", "requires_reconnection", "needs_review"].includes(p.status));
  const waiting = active.filter((p) => ["pending", "queued"].includes(p.status));
  const sending = active.some((p) => ["processing", "publishing"].includes(p.status));
  const done = published.length > 0 && !sending;
  const [manual, setManual] = useState<boolean | null>(null); // null = follow "done"; otherwise the admin chose
  const collapsed = manual ?? done;
  const names = (posts: SocialPost[]) => posts.map((p) => PLATFORM_LABELS[p.platform]).join(", ");
  const total = (key: "views" | "likes" | "comments") => {
    const values = published.map((p) => p.stats?.[key]).filter((n): n is number => typeof n === "number");
    return values.length ? values.reduce((x, y) => x + y, 0) : null;
  };
  const summary = published.some((p) => p.stats) ? statsText({ views: total("views"), likes: total("likes"), comments: total("comments") }) : "";
  const lastPublished = published.map((p) => p.publishedAt).filter(Boolean).sort().pop();

  const run: Run = async (work, done) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setPanel("none");
      setConfirm(null);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  function openCaptions() {
    if (panel === "captions") return setPanel("none");
    setCaptions(Object.fromEntries(job.posts.map((p) => [p.platform, p.caption])));
    setSelected(active.map((p) => p.platform));
    setPanel("captions");
  }

  function saveCaptions() {
    // Only send what was really changed, so untouched captions keep following the profile.
    const changed = Object.fromEntries(
      job.posts.filter((p) => captions[p.platform] !== p.caption).map((p) => [p.platform, captions[p.platform] ?? ""]),
    );
    run(() => social.updateJob(job.id, { platforms: selected, captions: changed }), "Saved");
  }

  /** Asks the AI for a suggestion. It only fills the boxes: nothing is saved until Save is pressed. */
  async function writeWithAi() {
    setWriting(true);
    try {
      const wanted = selected.filter((p) => job.posts.some((post) => post.platform === p));
      const { captions: suggested, problems } = await social.draftCaptions(job.id, wanted);
      setCaptions((c) => ({ ...c, ...suggested }));
      const failed = Object.values(problems);
      if (Object.keys(suggested).length) toast.success("Suggestions added. Read them, then press Save.");
      if (failed.length) toast.error(failed.join(" "));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setWriting(false);
    }
  }

  // One plain sentence about when this video goes live.
  const timing = job.removed
    ? "Removed from the queue"
    : job.paused
      ? "Paused"
      : sending
        ? "Publishing now…"
        : published.length > 0
          ? "Published " + formatWhen(lastPublished)
          : job.releasedAt
            ? "Sending…"
            : job.note
              ? "Waiting"
              : job.mode === "scheduled"
                ? "Goes live " + formatWhen(job.scheduledFor)
                : job.scheduledFor
                  ? "Goes live about " + formatWhen(job.scheduledFor)
                  : "Waiting in the queue";

  if (collapsed) {
    return (
      <li className="py-2">
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-sand/60"
          onClick={() => setManual(false)}
          aria-expanded={false}
          aria-label={"Show details for #" + pad(job.number) + " " + job.name}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumb ? <img src={thumb} alt="" className="size-10 shrink-0 rounded-md bg-sand object-cover" /> : <div className="size-10 shrink-0 rounded-md bg-sand" />}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              <span className="text-stone">#{pad(job.number)}</span> {job.name}
            </span>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm">
              <span className="inline-flex items-center gap-1 text-green-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> Published on {names(published)}
                {lastPublished && <span className="text-stone">· {formatWhen(lastPublished)}</span>}
              </span>
              {waiting.length > 0 && <span className="text-stone">Still to come: {names(waiting)}</span>}
              {summary && <span className="text-stone">{summary}</span>}
              {problems.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-amber-800"
                  title={problems.map((p) => PLATFORM_LABELS[p.platform] + ": " + (p.error || p.status.replace(/_/g, " "))).join(String.fromCharCode(10))}
                >
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" /> Needs attention: {names(problems)}
                </span>
              )}
            </span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-stone" aria-hidden="true" />
        </button>
      </li>
    );
  }

  return (
    <li className="py-5">
      <div className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb ? <img src={thumb} alt="" className="size-16 shrink-0 rounded-md bg-sand object-cover" /> : <div className="size-16 shrink-0 rounded-md bg-sand" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            <span className="text-stone">#{pad(job.number)}</span> {job.name}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium">
            <Clock className="size-4 shrink-0 text-stone" aria-hidden="true" /> {timing}
          </p>
          {job.note && <p className="mt-1 text-sm text-amber-900">{job.note}</p>}
        </div>
        {done && (
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-sand"
            onClick={() => setManual(true)}
            aria-expanded={true}
            aria-label="Hide details"
          >
            <ChevronUp className="size-5 text-stone" aria-hidden="true" />
          </button>
        )}
      </div>

      {active.every((p) => ["pending", "queued"].includes(p.status) && !p.error && !p.progress) ? (
        <p className="mt-2 text-sm text-stone">Posts to {names(active)}</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white/40">
          {active.map((post) => (
            <PostRow key={post.id} post={post} busy={busy} run={run} />
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-1">
        {job.removed ? (
          <button className={link} disabled={busy} onClick={() => run(() => social.jobAction(job.id, { action: "queue" }), "Added to the queue")}><ListPlus className="size-4" /> Add to queue</button>
        ) : (
          <>
            {unsent.length > 0 && <button className={link} disabled={busy} onClick={() => setConfirm("publish")}><Send className="size-4" /> Publish now</button>}
            {unsent.length > 0 && <button className={link} disabled={busy} onClick={() => setPanel(panel === "schedule" ? "none" : "schedule")}><CalendarClock className="size-4" /> Schedule</button>}
            <button className={link} disabled={busy} onClick={openCaptions} aria-expanded={panel === "captions"}><Pencil className="size-4" /> Captions</button>
            {(unsent.length > 0 || open) && (
              <button className={link} onClick={() => setMore((m) => !m)} aria-expanded={more}><MoreHorizontal className="size-4" /> More</button>
            )}
          </>
        )}
      </div>
      {more && !job.removed && (
        <div className="mt-1 flex flex-wrap gap-1 border-t border-ink/10 pt-2">
          {unsent.length > 0 && (
            <button className={link} disabled={busy} onClick={() => run(() => social.jobAction(job.id, { action: job.paused ? "resume" : "pause" }), job.paused ? "Resumed" : "Paused")}>
              {job.paused ? <><Play className="size-4" /> Resume</> : <><Pause className="size-4" /> Pause</>}
            </button>
          )}
          {unsent.length > 0 && (job.releasedAt || job.mode !== "queue") && (
            <button className={link} disabled={busy} onClick={() => run(() => social.jobAction(job.id, { action: "queue" }), "Added to the queue")}><ListPlus className="size-4" /> Back to the queue</button>
          )}
          {open && <button className={link + " text-red-700"} disabled={busy} onClick={() => setConfirm("remove")}><X className="size-4" /> Remove</button>}
        </div>
      )}

      {panel === "schedule" && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!when) return toast.error("Choose a date and time.");
            run(() => social.jobAction(job.id, { action: "schedule", scheduledFor: new Date(when).toISOString() }), "Scheduled");
          }}
        >
          <label className="block">
            <span className="label">Publish on</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="field" />
          </label>
          <button className="btn-solid" disabled={busy}>Schedule</button>
        </form>
      )}

      {panel === "captions" && (
        <div className="mt-3 rounded-xl border border-ink/10 bg-white/50 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            {PLATFORMS.map((platform) => {
              const post = job.posts.find((p) => p.platform === platform);
              const locked = post && ["publishing", "published", "needs_review"].includes(post.status);
              const on = selected.includes(platform);
              return (
                <div key={platform}>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={on}
                      disabled={locked}
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, platform] : s.filter((x) => x !== platform)))}
                    />
                    {PLATFORM_LABELS[platform]}
                    {post?.captionSource === "ai" && <span className="rounded bg-sand px-1.5 py-0.5 text-xs font-normal text-stone">AI-written</span>}
                  </label>
                  {on && post && (
                    <>
                      <textarea
                        aria-label={`${PLATFORM_LABELS[platform]} caption`}
                        className="field mt-2 !text-sm"
                        rows={5}
                        disabled={locked}
                        value={captions[platform] ?? ""}
                        onChange={(e) => setCaptions((c) => ({ ...c, [platform]: e.target.value }))}
                      />
                      <CaptionHint platform={platform} text={captions[platform] ?? ""} name={job.name} />
                    </>
                  )}
                  {on && !post && <p className="mt-2 text-sm text-stone">Save to create the caption from your template.</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn-solid" disabled={busy || writing} onClick={saveCaptions}>Save</button>
            <button className="btn-outline" disabled={busy || writing} onClick={writeWithAi}>
              <Sparkles className="size-4" /> {writing ? "Writing…" : "Write with AI"}
            </button>
            <button className="btn-outline" disabled={busy} onClick={() => setPanel("none")}>Cancel</button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirm === "publish"}
        title="Publish this video now?"
        confirmLabel="Publish now"
        busy={busy}
        onConfirm={() => run(() => social.jobAction(job.id, { action: "publish_now" }), "Publishing has started")}
        onCancel={() => setConfirm(null)}
      >
        <strong>#{pad(job.number)} {job.name}</strong> will be posted publicly to {unsent.map((p) => PLATFORM_LABELS[p.platform]).join(", ")}.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "remove"}
        title="Remove from the queue?"
        confirmLabel="Remove"
        destructive
        busy={busy}
        onConfirm={() => run(() => social.jobAction(job.id, { action: "remove" }), "Removed")}
        onCancel={() => setConfirm(null)}
      >
        Anything not yet posted is cancelled. Posts already published stay on each platform.
      </ConfirmDialog>
    </li>
  );
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0);

function ProgressBar({ progress }: { progress: NonNullable<SocialPost["progress"]> }) {
  const uploading = progress.stage === "uploading";
  const percent = progress.percent ?? 0;
  return (
    <div className="mt-2" role="status">
      <p className="text-xs text-stone">
        {uploading
          ? `Uploading ${percent}%${progress.bytesTotal ? ` (${megabytes(progress.bytesDone ?? 0)} of ${megabytes(progress.bytesTotal)} MB)` : ""}`
          : "Uploaded. Waiting for the platform to finish processing…"}
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden="true">
        <div className={`h-full rounded-full bg-ink transition-all duration-700 ${uploading ? "" : "animate-pulse"}`} style={{ width: uploading ? `${percent}%` : "100%" }} />
      </div>
    </div>
  );
}

function PostRow({ post, busy, run }: { post: SocialPost; busy: boolean; run: Run }) {
  const label = PLATFORM_LABELS[post.platform];
  const retryable = ["failed", "requires_reconnection", "needs_review"].includes(post.status);
  const [url, setUrl] = useState("");
  const [again, setAgain] = useState(false);

  return (
    <li className="px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {label}
          {post.captionSource === "ai" && <span className="ml-2 rounded bg-sand px-1.5 py-0.5 text-xs font-normal text-stone">AI caption</span>}
        </span>
        <span className="flex items-center gap-2">{post.publishedAt && <span className="text-xs text-stone">{formatWhen(post.publishedAt)}</span>}<PostStatusPill status={post.status} /></span>
      </div>
      {post.progress && <ProgressBar progress={post.progress} />}
      {post.error && <p className="mt-1 break-words text-xs text-red-800">{post.error}</p>}
      {post.status === "published" && statsText(post.stats) && <p className="mt-1 text-xs text-stone">{statsText(post.stats)}</p>}
            {post.url && (
        <a href={post.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs underline underline-offset-4">
          View post <ExternalLink className="size-3" />
        </a>
      )}
      {post.status === "published" && (
        <>
          <button className="ml-3 mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-stone underline underline-offset-4 hover:text-ink" disabled={busy} onClick={() => setAgain(true)}>
            <RefreshCw className="size-3" /> Post again
          </button>
          <ConfirmDialog
            open={again}
            title={`Post again to ${label}?`}
            confirmLabel="Post again"
            destructive
            busy={busy}
            onConfirm={() => { setAgain(false); run(() => social.repostPost(post.id), `Posting to ${label} again`); }}
            onCancel={() => setAgain(false)}
          >
            Use this only after you have <strong>deleted the video from {label}</strong>. If the old post is still there, the video will be posted twice.
          </ConfirmDialog>
        </>
      )}
      {retryable && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium underline underline-offset-4" disabled={busy} onClick={() => run(() => social.retryPost(post.id), `Retrying ${label}`)}>
            <RefreshCw className="size-3.5" /> {post.status === "needs_review" ? "It is not there: retry" : "Retry"}
          </button>
          {post.status === "needs_review" && (
            <form
              className="flex w-full flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => social.resolvePost(post.id, url.trim()), `Marked as published on ${label}`);
              }}
            >
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link to the post (optional)" aria-label={`Link to the ${label} post`} className="field min-w-0 flex-1 !py-1.5 !text-sm" />
              <button className="text-sm font-medium underline underline-offset-4" disabled={busy}>It was posted</button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
