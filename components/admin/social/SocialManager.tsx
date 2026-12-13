"use client";

import { useCallback, useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { AccountsTab } from "@/components/admin/social/AccountsTab";
import { JobList } from "@/components/admin/social/JobList";
import { OverviewTab } from "@/components/admin/social/OverviewTab";
import { SettingsTab } from "@/components/admin/social/SettingsTab";
import { LoadError, PLATFORM_LABELS, describeInterval } from "@/components/admin/social/shared";
import { Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import { pad } from "@/lib/format";
import * as social from "@/services/social";
import type { SocialOverview } from "@/types/social";

const TABS = [
  ["overview", "Overview"],
  ["queue", "Publishing queue"],
  ["history", "History"],
  ["accounts", "Connected accounts"],
  ["settings", "Settings"],
] as const;
type Tab = (typeof TABS)[number][0];

export function SocialManager() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<SocialOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Coming back from a platform's sign-in page: show how it went, then tidy the address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const failed = params.get("error");
    if (!connected && !failed && !params.get("tab")) return;
    if (params.get("tab") === "accounts") setTab("accounts");
    if (connected) toast.success(`${connected.charAt(0).toUpperCase()}${connected.slice(1)} connected`);
    if (failed) toast.error(failed);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    try {
      setData(await social.getOverview());
      setError(null);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load, tab]);

  async function togglePause() {
    setBusy(true);
    try {
      await social.updateSettings({ paused: !data!.paused });
      toast.success(data!.paused ? "Automatic publishing resumed" : "Automatic publishing paused");
      await load();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Social</p>
          <h1 className="display mt-2 text-4xl sm:text-5xl">Publishing</h1>
          {data && (
            <p className="mt-2 text-sm text-stone">
              {data.paused ? "Automatic publishing is paused." : `One video every ${describeInterval(data.intervalMinutes)}.`}
            </p>
          )}
        </div>
        {data && (
          <button className={data.paused ? "btn-solid" : "btn-outline"} onClick={togglePause} disabled={busy}>
            {data.paused ? <><Play className="size-4" /> Resume publishing</> : <><Pause className="size-4" /> Pause publishing</>}
          </button>
        )}
      </div>

      {data && !data.workerEnabled && (
        <p role="alert" className="mt-6 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">
          Background publishing is switched off on this server, so nothing will be posted. Set PUBLISH_WORKER_ENABLED=true on the live API.
        </p>
      )}

      {data?.inStep.enabled && data.inStep.behind.length > 0 && (
        <p role="status" className={`mt-6 rounded-lg px-4 py-3 text-sm ${data.inStep.holding ? "bg-amber-100 text-amber-950" : "bg-sand text-ink"}`}>
          <strong>Catching up.</strong>{" "}
          {data.inStep.behind
            .map((b) => `${PLATFORM_LABELS[b.platform]} still has ${b.count} video${b.count === 1 ? "" : "s"} to post (${b.numbers.map((n) => "#" + pad(n)).join(", ")}${b.count > b.numbers.length ? ", …" : ""})`)
            .join("; ")}
          .{" "}
          {data.inStep.holding ? "New videos wait until it has caught up." : "New videos are still going out."}
        </p>
      )}

      <div role="tablist" aria-label="Social publishing" className="mt-8 flex gap-1 overflow-x-auto border-b border-ink/15">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm ${tab === id ? "border-ink font-medium" : "border-transparent text-stone hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8" role="tabpanel">
        {tab === "queue" || tab === "history" ? (
          <JobList key={tab} view={tab} />
        ) : tab === "settings" ? (
          <SettingsTab onSaved={load} />
        ) : error ? (
          <LoadError message={error} onRetry={load} />
        ) : !data ? (
          <Skeleton className="h-64" />
        ) : tab === "overview" ? (
          <OverviewTab data={data} />
        ) : (
          <AccountsTab accounts={data.accounts} catchUp={data.catchUp ?? {}} waiting={data.waitingForConnection ?? {}} intervalMinutes={data.intervalMinutes} onChanged={load} />
        )}
      </div>
    </div>
  );
}
