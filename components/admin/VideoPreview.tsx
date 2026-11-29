"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { videoPoster, videoSources } from "@/lib/media";
import { captureThumbnail, formatDuration } from "@/lib/videoThumb";

/**
 * A local video shown as a real thumbnail with its length. Tap to play it right there, so you can
 * check exactly which clip it is before naming it. If this browser cannot show the local file, the
 * uploaded copy (`uploadedUrl`) supplies the picture and the playback once the upload has finished.
 */
export function VideoPreview({ src, uploadedUrl, className = "" }: { src: string; uploadedUrl?: string | null; className?: string }) {
  const [thumb, setThumb] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let made: string | null = null;
    setThumb(null);
    setDuration(null);
    setLoading(true);
    setPosterFailed(false);
    captureThumbnail(src, abort.signal).then((r) => {
      if (abort.signal.aborted) {
        if (r.thumb) URL.revokeObjectURL(r.thumb);
        return;
      }
      made = r.thumb;
      setThumb(r.thumb);
      setDuration(r.duration);
      setLoading(false);
    });
    return () => {
      abort.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [src]);

  const useUploaded = !loading && !thumb && Boolean(uploadedUrl);
  const poster = thumb ?? (useUploaded && !posterFailed ? videoPoster(uploadedUrl, 480) : null);
  const remote = useUploaded ? videoSources(uploadedUrl) : [];

  return (
    <div className={`relative aspect-[3/4] shrink-0 overflow-hidden rounded-lg bg-ink ${className}`}>
      {playing ? (
        <video
          key={remote.length ? "uploaded" : "local"}
          src={remote.length ? undefined : src}
          controls
          autoPlay
          playsInline
          className="size-full bg-ink object-contain"
          onEnded={() => setPlaying(false)}
        >
          {remote.map((s) => (
            <source key={s.src} src={s.src} type={s.type} />
          ))}
        </video>
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label="Play this video" className="group relative block size-full">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" draggable={false} onError={() => setPosterFailed(true)} className="size-full object-cover" />
          )}
          {loading && <span className="absolute inset-0 animate-pulse bg-ash" aria-hidden />}
          {!loading && !poster && (
            <span className="absolute inset-x-1 top-2 text-center text-[11px] leading-tight text-white/80">No preview yet</span>
          )}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-black/55 text-white transition group-hover:bg-black/75">
              <Play className="size-5 translate-x-px" fill="currentColor" />
            </span>
          </span>
          {duration && (
            <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-medium text-white">
              {formatDuration(duration)}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
