"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Bell, BellOff, CheckCircle2 } from "lucide-react";
import { PLATFORM_LABELS } from "@/components/admin/social/shared";
import { pad } from "@/lib/format";
import * as social from "@/services/social";
import type { ActivityItem } from "@/types/social";

const CURSOR_KEY = "pp:activity-since";
const POLL_MS = 15_000;
const SHOW_MS = 7_000;

interface Banner {
  id: string;
  tone: "good" | "warn";
  title: string;
  body: string;
  url: string;
}

function describe(item: ActivityItem): Banner {
  const who = `#${pad(item.number)} ${item.name}`.trim();
  const where = PLATFORM_LABELS[item.platform];
  if (item.kind === "published") return { id: item.id, tone: "good", title: `Published on ${where}`, body: who, url: item.url };
  const title =
    item.kind === "reconnect" ? `${where} needs to be reconnected` : item.kind === "review" ? `Check ${where}` : `${where} could not post`;
  return { id: item.id, tone: "warn", title, body: `${who}${item.message ? " · " + item.message : ""}`, url: "" };
}

/** Several at once (for example after being away) become one line instead of a wall of banners. */
function toBanners(items: ActivityItem[]): Banner[] {
  const good = items.filter((i) => i.kind === "published");
  const problems = items.filter((i) => i.kind !== "published");
  const out: Banner[] = problems.slice(0, 3).map(describe);
  if (good.length > 3) {
    out.push({ id: "many:" + good[0].id, tone: "good", title: `${good.length} videos went live`, body: "Open Social to see them", url: "" });
  } else {
    out.push(...good.map(describe));
  }
  return out;
}

async function deviceNotify(b: Banner) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = { body: b.body, tag: b.id, icon: "/icon.svg", data: { url: b.url || "/sharp/social" } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(b.title, options));
    new Notification(b.title, options);
  } catch {
    /* some browsers only allow notifications from a service worker; nothing else to try */
  }
}

/** Drop-down banners, like a phone's notifications, for videos that have just gone live. */
export function PublishNotifier() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const cursor = useRef<string | null>(null);
  const seen = useRef(new Set<string>());

  const dismiss = useCallback((id: string) => setBanners((b) => b.filter((x) => x.id !== id)), []);

  const poll = useCallback(async () => {
    try {
      const result = await social.getActivity(cursor.current);
      const first = cursor.current === null;
      cursor.current = result.now;
      localStorage.setItem(CURSOR_KEY, result.now);
      if (first) return;
      const fresh = result.items.filter((i) => !seen.current.has(i.id));
      fresh.forEach((i) => seen.current.add(i.id));
      const next = toBanners(fresh);
      if (!next.length) return;
      if (document.hidden) next.forEach(deviceNotify);
      setBanners((b) => [...b, ...next].slice(-4));
    } catch {
      /* a missed check is retried on the next tick */
    }
  }, []);

  useEffect(() => {
    cursor.current = localStorage.getItem(CURSOR_KEY);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    poll();
    const timer = setInterval(() => !document.hidden && poll(), POLL_MS);
    const onVisible = () => !document.hidden && poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[110] flex flex-col items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      {banners.map((b) => (
        <BannerCard key={b.id} banner={b} onDismiss={() => dismiss(b.id)} />
      ))}
    </div>
  );
}

function BannerCard({ banner, onDismiss }: { banner: Banner; onDismiss: () => void }) {
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const hold = useRef(false);

  useEffect(() => {
    const enter = requestAnimationFrame(() => setShown(true));
    const timer = setInterval(() => !hold.current && setShown(false), SHOW_MS);
    return () => {
      cancelAnimationFrame(enter);
      clearInterval(timer);
    };
  }, []);

  // Once it has slid away, remove it.
  useEffect(() => {
    if (shown) return;
    const t = setTimeout(onDismiss, 350);
    return () => clearTimeout(t);
  }, [shown, onDismiss]);

  const Icon = banner.tone === "good" ? CheckCircle2 : AlertTriangle;
  const open = () => {
    if (banner.url) window.open(banner.url, "_blank", "noopener");
    else if (!location.pathname.startsWith("/sharp/social")) location.assign("/sharp/social");
    setShown(false);
  };

  return (
    <div
      role={banner.tone === "warn" ? "alert" : "status"}
      onPointerEnter={() => (hold.current = true)}
      onPointerLeave={() => (hold.current = false)}
      onPointerDown={(e) => (start.current = e.clientY)}
      onPointerMove={(e) => start.current !== null && setDrag(Math.min(0, e.clientY - start.current))}
      onPointerUp={() => {
        if (drag < -30) setShown(false);
        start.current = null;
        setDrag(0);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(0);
      }}
      style={{ transform: shown ? `translateY(${drag}px)` : "translateY(-140%)", touchAction: "pan-x" }}
      className={`pointer-events-auto w-full max-w-sm select-none rounded-2xl bg-ink/95 text-paper shadow-2xl ring-1 ring-paper/10 backdrop-blur transition-[transform,opacity] ${
        drag ? "duration-0" : "duration-300"
      } ${shown ? "opacity-100" : "opacity-0"}`}
    >
      <button type="button" onClick={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${banner.tone === "good" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{banner.title}</span>
          <span className="block truncate text-sm text-paper/70">{banner.body}</span>
        </span>
        <span className="self-start text-[11px] text-paper/50">now</span>
      </button>
    </div>
  );
}

/** Lets this browser show alerts even when the dashboard is in a background tab. */
export function AlertsToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<NotificationPermission | "unsupported">("unsupported");
  useEffect(() => {
    if (typeof Notification !== "undefined") setState(Notification.permission);
  }, []);
  if (state === "unsupported" || state === "denied") return null;
  const on = state === "granted";
  return (
    <button
      type="button"
      onClick={async () => {
        if (!on) setState(await Notification.requestPermission());
      }}
      disabled={on}
      aria-label={on ? "Phone alerts are on" : "Turn on phone alerts"}
      className={`flex items-center gap-2 text-sm text-paper/80 hover:text-paper disabled:text-paper/50 ${compact ? "" : "mt-3"}`}
    >
      {on ? <Bell className="size-4" /> : <BellOff className="size-4" />}
      {!compact && (on ? "Phone alerts on" : "Turn on phone alerts")}
    </button>
  );
}
