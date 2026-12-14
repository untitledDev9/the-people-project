"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CaptionHint, LoadError, PLATFORM_LABELS, describeInterval } from "@/components/admin/social/shared";
import { Playbook } from "@/components/admin/social/Playbook";
import { Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { getErrorMessage } from "@/lib/api";
import * as social from "@/services/social";
import { PLATFORMS, type SocialSettings } from "@/types/social";

const PRESETS = [30, 60, 120, 180];
const SAMPLE: Record<string, string> = { number: "0001", name: "Ada", location: "Ikorodu, Lagos", event: "Open mic night" };

/** What a template looks like for an example person. */
const preview = (template: string) => template.replace(/\{(\w+)\}/g, (match, key: string) => SAMPLE[key] ?? match);

export function SettingsTab({ onSaved }: { onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<SocialSettings | null>(null);
  const [custom, setCustom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    setError(null);
    social
      .getSettings()
      .then((s) => {
        setForm(s);
        setCustom(!PRESETS.includes(s.intervalMinutes));
      })
      .catch((e) => setError(getErrorMessage(e)));
  }
  useEffect(load, []);

  if (error) return <LoadError message={error} onRetry={load} />;
  if (!form) return <Skeleton className="h-96" />;

  const set = <K extends keyof SocialSettings>(key: K, value: SocialSettings[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      // Pausing has its own button at the top of the page, so it is not overwritten here.
      const { paused: _paused, aiConfigured: _configured, playbook: _playbook, ...rest } = form!;
      setForm(await social.updateSettings(rest));
      toast.success("Settings saved");
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-10">
      <section className="space-y-4">
        <h2 className="display text-2xl">Schedule</h2>
        <label className="block">
          <span className="label">Time between videos</span>
          <select
            className="field"
            value={custom ? "custom" : form.intervalMinutes}
            onChange={(e) => {
              setCustom(e.target.value === "custom");
              if (e.target.value !== "custom") set("intervalMinutes", Number(e.target.value));
            }}
          >
            {PRESETS.map((m) => <option key={m} value={m}>{describeInterval(m)}</option>)}
            <option value="custom">Custom</option>
          </select>
        </label>
        {custom && (
          <label className="block">
            <span className="label">Minutes between videos (at least 5)</span>
            <input type="number" min={5} max={10080} required className="field" value={form.intervalMinutes || ""} onChange={(e) => set("intervalMinutes", Number(e.target.value))} />
          </label>
        )}
        <p className="text-sm text-stone">Each platform limits how many videos it takes in a day. Anything over the limit goes out later.</p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5" checked={form.autoEnqueue} onChange={(e) => set("autoEnqueue", e.target.checked)} />
          <span>Add new participant videos to the queue automatically</span>
        </label>
        <label className="block">
          <span className="label">Wait at least this many minutes before posting a new video</span>
          <input type="number" min={0} max={1440} required className="field" value={form.holdMinutes} onChange={(e) => set("holdMinutes", Number(e.target.value))} />
        </label>
      </section>

      <section>
        <h2 className="display text-2xl">Platforms for new videos</h2>
        <div className="mt-3 flex flex-wrap gap-5">
          {PLATFORMS.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5"
                checked={form.defaultPlatforms.includes(p)}
                onChange={(e) => set("defaultPlatforms", e.target.checked ? [...form.defaultPlatforms, p] : form.defaultPlatforms.filter((x) => x !== p))}
              />
              {PLATFORM_LABELS[p]}
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="display text-2xl">Keep platforms in step</h2>
        <p className="text-sm text-stone">
          A new video is only started once every connected platform has posted the earlier ones. When you connect a new platform, it catches up first and
          nothing new goes out until it has. Turn it off, or loosen it, if you would rather not wait.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={form.keepInStep} onChange={(e) => set("keepInStep", e.target.checked)} />
          Wait for connected platforms to catch up
        </label>
        <label className="block">
          <span className="label">A platform may be this many videos behind before new videos wait</span>
          <input
            type="number"
            min={0}
            max={50}
            required
            disabled={!form.keepInStep}
            className="field"
            value={form.maxBehind}
            onChange={(e) => set("maxBehind", Number(e.target.value))}
          />
          <span className="mt-1 block text-xs text-stone">0 means fully in step. For example, 3 lets a platform still owe up to 3 videos while new ones continue.</span>
        </label>
        <fieldset disabled={!form.keepInStep}>
          <legend className="label">Never wait for</legend>
          <div className="mt-2 flex flex-wrap gap-5">
            {PLATFORMS.map((p) => (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={form.stepIgnore.includes(p)}
                  onChange={(e) => set("stepIgnore", e.target.checked ? [...form.stepIgnore, p] : form.stepIgnore.filter((x) => x !== p))}
                />
                {PLATFORM_LABELS[p]}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="space-y-4">
        <h2 className="display text-2xl">AI captions</h2>
        <p className="text-sm text-stone">
          The AI is given the person&apos;s name, number and location, plus the text below, and writes a caption for each platform that fits its length.
          The templates further down are used when the AI is off or fails.
        </p>
        {!form.aiConfigured && (
          <p className="rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">
            The AI is not connected yet. Add GROQ_API_KEY to the server (Render → Environment) and redeploy.
          </p>
        )}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5" checked={form.aiEnabled} onChange={(e) => set("aiEnabled", e.target.checked)} />
          <span>Write captions with AI for new videos</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5" checked={form.researchEnabled} onChange={(e) => set("researchEnabled", e.target.checked)} />
          <span>
            Let the AI research before each video goes out
            <span className="mt-0.5 block text-xs text-stone">
              It studies how your earlier videos did and what is working for similar videos, then rewrites the captions nobody edited by hand.
            </span>
          </span>
        </label>
        <label className="block">
          <span className="label">Start the research this many minutes before a video goes out</span>
          <input
            type="number"
            min={1}
            max={120}
            required
            disabled={!form.researchEnabled}
            className="field"
            value={form.researchLeadMinutes}
            onChange={(e) => set("researchLeadMinutes", Number(e.target.value))}
          />
        </label>
        <Playbook playbook={form.playbook} onRefreshed={(playbook) => set("playbook", playbook)} disabled={!form.aiConfigured} />
        <label className="block">
          <span className="label">What the AI knows about the project</span>
          <textarea rows={9} className="field !text-sm" value={form.aiBrief} onChange={(e) => set("aiBrief", e.target.value)} />
          <span className="mt-1 block text-xs text-stone">Describe the project and the tone you want. You can add rules, such as words to avoid or hashtags to always keep.</span>
        </label>
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="display text-2xl">Caption templates</h2>
          <p className="mt-2 text-sm text-stone">
            Use {"{number}"}, {"{name}"}, {"{location}"} and {"{event}"}. A line is left out when its value is empty. The person&apos;s name is always included: if a template has no {"{name}"}, &quot;Meet &lt;name&gt;&quot; is added for you. Changes apply to videos queued from now on.
          </p>
        </div>
        {PLATFORMS.map((p) => (
          <div key={p} className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="label">{PLATFORM_LABELS[p]}</span>
              <textarea rows={5} className="field !text-sm" value={form.captionTemplates[p]} onChange={(e) => set("captionTemplates", { ...form.captionTemplates, [p]: e.target.value })} />
            </label>
            <div>
              <span className="label">Preview</span>
              <p className="whitespace-pre-wrap break-words rounded-lg bg-sand/60 px-4 py-3 text-sm">{preview(form.captionTemplates[p])}</p>
              <CaptionHint platform={p} text={preview(form.captionTemplates[p])} />
            </div>
          </div>
        ))}
      </section>

      <button className="btn-solid" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
