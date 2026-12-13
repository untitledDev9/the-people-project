"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import * as social from "@/services/social";
import { describeInterval } from "@/components/admin/social/shared";
import type { Platform, SocialAccount } from "@/types/social";

const STATUS_TEXT: Record<SocialAccount["status"], string> = {
  connected: "Connected",
  expired: "Sign-in expired: reconnect",
  invalid: "Sign-in no longer valid: reconnect",
  disconnected: "Not connected",
};

export function AccountsTab({
  accounts,
  catchUp,
  waiting,
  intervalMinutes,
  onChanged,
}: {
  accounts: SocialAccount[];
  catchUp: Partial<Record<Platform, number>>;
  waiting: Partial<Record<Platform, number>>;
  intervalMinutes: number;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [target, setTarget] = useState<SocialAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [catching, setCatching] = useState<SocialAccount | null>(null);
  const [skipping, setSkipping] = useState<SocialAccount | null>(null);

  async function connect(a: SocialAccount) {
    setConnecting(a.platform);
    try {
      window.location.assign(await social.startConnect(a.platform)); // on to the platform's own sign-in page
    } catch (e) {
      toast.error(getErrorMessage(e));
      setConnecting(null);
    }
  }

  async function disconnect() {
    if (!target) return;
    setBusy(true);
    try {
      await social.disconnectAccount(target.platform);
      toast.success(`${target.label} disconnected`);
      setTarget(null);
      onChanged();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function runCatchUp() {
    if (!catching) return;
    setBusy(true);
    try {
      const { added } = await social.catchUpPlatform(catching.platform);
      toast.success(`${added} earlier video${added === 1 ? "" : "s"} added to ${catching.label}`);
      setCatching(null);
      onChanged();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function runSkip() {
    if (!skipping) return;
    setBusy(true);
    try {
      const { cancelled } = await social.skipPlatform(skipping.platform);
      toast.success(`Stopped sending ${cancelled} video${cancelled === 1 ? "" : "s"} to ${skipping.label}`);
      setSkipping(null);
      onChanged();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ul className="divide-y divide-ink/10 border-y border-ink/10">
        {accounts.map((a) => (
          <li key={a.platform} className="flex flex-wrap items-center gap-4 py-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {a.avatarUrl ? <img src={a.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-12 rounded-full object-cover" /> : (
              <div className="flex size-12 items-center justify-center rounded-full bg-sand text-sm font-medium">{a.label[0]}</div>
            )}
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-medium">{a.label}</p>
              {a.displayName && <p className="truncate text-sm">{a.displayName}{a.username ? ` (@${a.username})` : ""}</p>}
              <p className={`text-sm ${a.status === "expired" || a.status === "invalid" ? "text-red-700" : "text-stone"}`}>{STATUS_TEXT[a.status]}</p>
              {a.error && <p className="text-xs text-red-800">{a.error}</p>}
              {a.status === "connected" && (catchUp[a.platform] ?? 0) > 0 && (
                <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">
                  <strong>{catchUp[a.platform]}</strong> earlier video{catchUp[a.platform] === 1 ? " has" : "s have"} no {a.label} post yet, so they were never sent there.
                </p>
              )}
              {a.status === "disconnected" && (waiting[a.platform] ?? 0) > 0 && (
                <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">
                  <strong>{waiting[a.platform]}</strong> video{waiting[a.platform] === 1 ? " is" : "s are"} waiting for {a.label} to be connected. Not using {a.label}? Stop sending to it and they stop showing as problems.
                </p>
              )}
              {a.status !== "connected" && !a.available && <p className="mt-1 text-xs text-stone">Connecting is not built yet.</p>}
              {a.status !== "connected" && a.missingConfig.length > 0 && (
                <p className="mt-1 break-words text-xs text-amber-900">Needs configuration on the server: {a.missingConfig.join(", ")}</p>
              )}
            </div>
            {a.status === "disconnected" ? (
              <div className="flex flex-wrap gap-2">
              {(waiting[a.platform] ?? 0) > 0 && <button className="btn-outline" onClick={() => setSkipping(a)}>Stop sending to {a.label}</button>}
              <button
                className="btn-outline"
                disabled={!a.available || a.missingConfig.length > 0 || connecting !== null}
                title={a.available ? undefined : "Available once this integration is built"}
                onClick={() => connect(a)}
              >
                {connecting === a.platform ? "Opening…" : "Connect"}
              </button>
              </div>
            ) : (
              <div className="flex gap-2">
                {a.status !== "connected" && (
                  <button className="btn-solid" disabled={connecting !== null} onClick={() => connect(a)}>
                    {connecting === a.platform ? "Opening…" : "Reconnect"}
                  </button>
                )}
                {a.status === "connected" && (catchUp[a.platform] ?? 0) > 0 && (
                  <button className="btn-solid" onClick={() => setCatching(a)}>Add earlier videos</button>
                )}
                <button className="btn-outline" onClick={() => setTarget(a)}>Disconnect</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={Boolean(catching)}
        title={`Send earlier videos to ${catching?.label}?`}
        confirmLabel={`Add ${catching ? catchUp[catching.platform] : 0} videos`}
        busy={busy}
        onConfirm={runCatchUp}
        onCancel={() => setCatching(null)}
      >
        All {catching ? catchUp[catching.platform] : 0} earlier videos that were never sent to {catching?.label} will be posted there, oldest first, one every {describeInterval(intervalMinutes)}. New videos wait until it has caught up, unless you chose &quot;Never wait for&quot; {catching?.label} in Settings. {catching?.label} is also turned on for new videos.
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(skipping)}
        title={`Stop sending to ${skipping?.label}?`}
        confirmLabel={`Stop sending to ${skipping?.label}`}
        destructive
        busy={busy}
        onConfirm={runSkip}
        onCancel={() => setSkipping(null)}
      >
        Every video still waiting for {skipping?.label} is taken off it, and new videos will not include it. Posts already published stay up. You can connect {skipping?.label} later and use &quot;Add earlier videos&quot; to send them.
      </ConfirmDialog>
      <ConfirmDialog open={Boolean(target)} title={`Disconnect ${target?.label}?`} confirmLabel="Disconnect" destructive busy={busy} onConfirm={disconnect} onCancel={() => setTarget(null)}>
        Videos for this platform will wait until it is connected again. Posts already published stay up.
      </ConfirmDialog>
    </>
  );
}
