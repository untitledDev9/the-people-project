import { VideoSources } from "@/components/VideoSources";
import { optimize, videoPoster } from "@/lib/media";
import type { Moment } from "@/types";

/** The clip or photo of one behind-the-scenes moment, filling a 4:5 frame without cropping videos. */
export function MomentMedia({ moment, className = "" }: { moment: Moment; className?: string }) {
  const label = moment.caption || "Behind-the-scenes moment";
  if (moment.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={optimize(moment.url, 800) ?? moment.url} alt={label} loading="lazy" className={`aspect-[4/5] bg-sand object-cover ${className}`} />
    );
  }
  return (
    <video
      controls
      playsInline
      preload="none"
      poster={videoPoster(moment.url, 800) ?? undefined}
      aria-label={label}
      className={`aspect-[4/5] bg-ink object-contain ${className}`}
    >
      <VideoSources url={moment.url} />
    </video>
  );
}
