import { MomentMedia } from "@/components/MomentMedia";
import { TikTokButton } from "@/components/TikTokButton";
import { formatDate } from "@/lib/format";
import type { Moment } from "@/types";

export function MomentCard({ moment, tiktok }: { moment: Moment; tiktok: string | null | undefined }) {
  return (
    <figure>
      <div className="flex gap-3">
        <MomentMedia moment={moment} className="w-full min-w-0 flex-1" />
        {moment.kind === "video" && <TikTokButton href={tiktok} />}
      </div>
      <figcaption className="mt-3">
        {moment.caption && <p className="leading-relaxed">{moment.caption}</p>}
        <p className="mt-1 text-xs uppercase tracking-[0.2em] text-stone">{formatDate(moment.createdAt, "short")}</p>
      </figcaption>
    </figure>
  );
}
