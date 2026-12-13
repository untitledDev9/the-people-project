"use client";

import { useState, type ReactNode } from "react";
import {
  AlertTriangle, CalendarClock, Check, ChevronDown, Clock, ExternalLink, ListPlus, Loader2, MoreHorizontal, Pause, Pencil, Play, RefreshCw, Search, Send, Sparkles, X,
} from "lucide-react";
import { CaptionHint, PLATFORM_LABELS, PostStatusPill, formatSoon, formatWhen, statsText, untilText } from "@/components/admin/social/shared";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import { optimize, videoPoster } from "@/lib/media";
import * as social from "@/services/social";
import { PLATFORMS, type Platform, type PublishingJob, type SocialPost } from "@/types/social";

type Panel = "none" | "captions" | "schedule";
type Run = (work: () => Promise<unknown>, done: string) => void;

const link = "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm hover:bg-sand disabled:opacity-50";
const PROBLEM = ["failed", "requires_reconnection", "needs_review"];
const SENDING = ["processing", "publishing"];
/** A video handed to the worker normally starts within a minute. Longer than this is worth pointing out. */
const OVERDUE_MS = 5 * 60_000;

type Tone = "done" | "live" | "wait" | "bad";

/** One platform of one video, as a short chip: what is happening there right now. */
function chipOf(post: SocialPost, now: number): { label: string; tone: Tone; icon: ReactNode } {
  const name = PLATFORM_LABELS[post.platform];
  const icon = "size-3.5 shrink-0";
  if (post.status === "published") return { label: name, tone: "done", icon: <Check className={icon} aria-hidden="true" /> };
  if (SENDING.includes(post.status) || post.progress) {
    const p = post.progress;
    const label = p?.stage === "uploading" && p.percent !== null ? `${name} ${p.percent}%` : p ? `${name} processing` : `${name} sending`;
    return { label, tone: "live", icon: <Loader2 className={`${icon} animate-spin`} aria-hidden="true" /> };
  }
  if (post.status === "requires_reconnection") return { label: `${name} not connected`, tone: "bad", icon: <AlertTriangle className={icon} aria-hidden="true" /> };
  if (post.status === "needs_review") return { label: `${name} check it`, tone: "bad", icon: <AlertTriangle className={icon} aria-hidden="true" /> };
  if (post.status === "failed") return { label: `${name} failed`, tone: "bad", icon: <AlertTriangle className={icon} aria-hidden="true" /> };
  const later = new Date(post.nextAttemptAt).getTime() > now + 60_000;
  return { label: later ? `${name} ${formatSoon(post.nextAttemptAt)}` : `${name} waiting`, tone: "wait", icon: <Clock className={icon} aria-hidden="true" /> };
}

const TONES: Record<Tone, string> = {
  done: "border-green-800/20 bg-green-100 text-green-900",
  live: "border-ink bg-ink text-paper",
  wait: "border-ink/20 bg-transparent text-ink",
  bad: "border-amber-400 bg-amber-100 text-amber-950",
};

/** The one sentence that answers "what is happening with this video?". */
function headline(job: PublishingJob, now: number): { text: string; tone: "normal" | "warn" } {
  const active = job.posts.filter((p) => p.status !== "cancelled");
  const names = (list: SocialPost[]) => list.map((p) => PLATFORM_LABELS[p.platform]).join(", ");
  const sending = active.filter((p) => SENDING.includes(p.status) || p.progress);
  const waiting = active.filter((p) => ["pending", "queued"].includes(p.status) && !p.progress);
  const problems = active.filter((p) => PROBLEM.includes(p.status));
  const published = active.filter((p) => p.status === "published");
  const lastPublished = published.map((p) => p.publishedAt).filter(Boolean).sort().pop();

  if (job.removed) return { text: "Removed from the queue", tone: "normal" };
  if (sending.length) return { text: `Sending now to ${names(sending)}`, tone: "normal" };
  if (problems.length) return { text: `Needs attention: ${names(problems)}`, tone: "warn" };
  if (job.paused) return { text: "Paused", tone: "normal" };

  if (job.releasedAt && waiting.length) {
    const soonest = Math.min(...waiting.map((p) => new Date(p.nextAttemptAt).getTime()));
    if (soonest > now + 60_000) return { text: `${names(waiting)}: next try ${formatSoon(new Date(soonest).toISOString())}`, tone: "normal" };
    if (now - new Date(job.releasedAt).getTime() > OVERDUE_MS) {
      const mins = Math.round((now - new Date(job.releasedAt).getTime()) / 60_000);
      return { text: `${names(waiting)} ${waiting.length === 1 ? "has" : "have"} not started yet, ${mins} min after being released. Check that publishing is running.`, tone: "warn" };
    }
    return { text: `Starting now: ${names(waiting)}`, tone: "normal" };
  }
  if (published.length && !waiting.length) return { text: `Published ${formatSoon(lastPublished)}`, tone: "normal" };
  if (job.note) return { text: `Waiting: ${job.note}`, tone: "warn" };
  if (job.mode === "scheduled" && job.scheduledFor) return { text: `Scheduled for ${formatSoon(job.scheduledFor)} (${untilText(job.scheduledFor, now)})`, tone: "normal" };
  if (job.scheduledFor) return { text: `Goes live about ${formatSoon(job.scheduledFor)} (${untilText(job.scheduledFor, now)})`, tone: "normal" };
  return { text: "Waiting in the queue", tone: "normal" };
}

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
  const [researching, setResearching] = useState(false);

  const now = Date.now();
  const active = job.posts.filter((p) => p.status !== "cancelled");
  const unsent = active.filter((p) => ["pending", "queued", "processing"].includes(p.status));
  const open = active.some((p) => p.status !== "published");
  const published = active.filter((p) => p.status === "published");
  const problems = active.filter((p) => PROBLEM.includes(p.status));
  const sending = active.some((p) => SENDING.includes(p.status) || p.progress);
  const detailed = active.filter((p) => p.status !== "pending" && !(p.status === "queued" && !p.progress && !p.error));
  const thumb = optimize(job.portraitUrl, 160) ?? videoPoster(job.videoUrl, 160);
  const say = headline(job, now);

  // Open by itself when something needs a look. Otherwise it stays one tidy card until tapped.
  const [manual, setManual] = useState<boolean | null>(null);
  const expanded = manual ?? (problems.length > 0 || sending);

  const total = (key: "views" | "likes" | "comments") => {
    const values = published.map((p) => p.stats?.[key]).filter((n): n is number => typeof n === "number");
    return values.length ? values.reduce((x, y) => x + y, 0) : null;
  };
  const summary = published.some((p) => p.stats) ? statsText({ views: total("views"), likes: total("likes"), comments: total("comments") }) : "";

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

  async function researchNow() {
    setResearching(true);
    try {
      const r = await social.researchJob(job.id);
      if (r.error) toast.error(r.summary);
      else toast.success(r.changed.length ? `Captions rewritten for ${r.changed.map((p) => PLATFORM_LABELS[p]).join(", ")}` : r.summary);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResearching(false);
    }
  }

  return (
    <li className={`rounded-xl border bg-white/50 ${problems.length ? "border-amber-400" : sending ? "border-ink" : "border-ink/10"}`}>
      <button
        type="button"
        className="flex w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-sand/40 sm:gap-4 sm:p-4"
        onClick={() => setManual(!expanded)}
        aria-expanded={expanded}
        aria-label={`${expanded ? "Hide" : "Show"} details for #${pad(job.number)} ${job.name}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb ? <img src={thumb} alt="" className="size-12 shrink-0 rounded-lg bg-sand object-cover sm:size-14" /> : <div className="size-12 shrink-0 rounded-lg bg-sand sm:size-14" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            <span className="text-stone">#{pad(job.number)}</span> {job.name}
          </span>
          <span className={`mt-0.5 block text-sm ${say.tone === "warn" ? "font-medium text-amber-900" : "text-stone"}`}>{say.text}</span>
          <span className="mt-2 flex flex-wrap gap-1.5" aria-label="Where this video is going">
            {active.map((post) => {
              const chip = chipOf(post, now);
              return (
                <span key={post.id} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${TONES[chip.tone]}`}>
                  {chip.icon} {chip.label}
                </span>
              );
            })}
          </span>
          {summary && <span className="mt-1.5 block text-xs text-stone">{summary}</span>}
        </span>
        <ChevronDown className={`mt-1 size-5 shrink-0 text-stone transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {expanded && (
        <div className="border-t border-ink/10 px-3 pb-4 pt-3 sm:px-4">
          {job.note && <p className="mb-3 text-sm text-amber-900">{job.note}</p>}

          {/* Posts that are simply waiting are already shown as chips above. Only the ones with something to say get a row. */}
          {detailed.length > 0 && (
            <ul className="divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white/60">
              {detailed.map((post) => (
                <PostRow key={post.id} post={post} busy={busy} run={run} />
              ))}
            </ul>
          )}

          {job.research && (
            <div className="mt-3 rounded-lg bg-sand/60 px-3 py-2.5 text-sm">
              <p className="flex items-center gap-1.5 font-medium">
                <Search className="size-4 shrink-0" aria-hidden="true" /> AI research · {formatWhen(job.research.at)}
              </p>
              <p className="mt-1 text-stone">
                {job.research.summary}
                {job.research.compared > 0 && <span> Compared with {job.research.compared} videos.</span>}
              </p>
              {job.research.changed.length > 0 && (
                <p className="mt-1 text-xs text-stone">Rewrote {job.research.changed.map((p) => PLATFORM_LABELS[p]).join(", ")}.</p>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1">
            {job.removed ? (
              <button className={link} disabled={busy} onClick={() => run(() => social.jobAction(job.id, { action: "queue" }), "Added to the queue")}><ListPlus className="size-4" /> Add to queue</button>
            ) : (
              <>
                {unsent.length > 0 && <button className={link + " bg-ink text-paper hover:bg-ink/85"} disabled={busy} onClick={() => setConfirm("publish")}><Send className="size-4" /> Publish now</button>}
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
                <button className={link} disabled={busy || researching} onClick={researchNow}>
                  {researching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {researching ? "Researching…" : "Research and rewrite captions"}
                </button>
              )}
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
  const retryable = PROBLEM.includes(post.status);
  const [url, setUrl] = useState("");
  const [again, setAgain] = useState(false);

  return (
    <li className="px-3 py-2.5">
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
        <a href={post.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs underline underline-offset-4">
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
