/** Points in the clip to try, as a share of its length. Later ones are only used if earlier frames are black. */
const POSITIONS = [0.1, 0.35, 0.65];
/** Browsers run out of video decoders when many clips load together and hand back black frames. */
const MAX_AT_ONCE = 2;

type Result = { thumb: string | null; duration: number | null };

let running = 0;
const waiting: (() => void)[] = [];

/**
 * Grabs a real frame from a local video so you can tell which clip it is. A bare <video> shows the
 * very first frame, which is usually black (or nothing at all on phones) until it is played.
 * Resolves with thumb = null when the browser cannot decode the picture (e.g. iPhone HEVC in Chrome).
 * Clips wait their turn; a request cancelled while waiting never loads.
 */
export async function captureThumbnail(src: string, signal?: AbortSignal, maxWidth = 480): Promise<Result> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else running++;
  try {
    return signal?.aborted ? { thumb: null, duration: null } : await capture(src, maxWidth);
  } finally {
    const next = waiting.shift();
    if (next) next(); // hands over the slot
    else running--;
  }
}

function isBlack(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = ctx.getImageData(0, 0, width, height);
  // Every 40th pixel is plenty to tell an empty frame from a real one.
  for (let i = 0; i < data.length; i += 160) {
    if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 24) return false;
  }
  return true;
}

function capture(src: string, maxWidth: number): Promise<Result> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    let finished = false;
    let attempt = 0;

    const finish = (thumb: string | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null;
      v.removeAttribute("src");
      v.load();
      resolve({ thumb, duration });
    };
    const timer = setTimeout(() => finish(null), 15000);

    // A little way in: past the black/blurry opening frame, but still inside very short clips.
    const seek = () => {
      const d = v.duration;
      v.currentTime = Number.isFinite(d) && d > 0 ? Math.max(0.05, d * POSITIONS[attempt]) : 0.05;
    };

    const draw = () => {
      if (finished) return;
      try {
        // No width means the sound decodes but the picture does not.
        if (!v.videoWidth) return finish(null);
        const scale = Math.min(1, maxWidth / v.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        if (isBlack(ctx, canvas.width, canvas.height)) {
          if (++attempt < POSITIONS.length) return seek();
          return finish(null);
        }
        canvas.toBlob((blob) => finish(blob ? URL.createObjectURL(blob) : null), "image/jpeg", 0.8);
      } catch {
        finish(null);
      }
    };

    v.onerror = () => finish(null);
    v.onloadeddata = () => {
      v.onloadeddata = null;
      seek();
    };
    // The frame is not always ready to copy the instant the seek ends.
    v.onseeked = () => setTimeout(draw, 80);
    v.src = src;
  });
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || !Number.isFinite(seconds)) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** When the clip was recorded (the file's own timestamp), e.g. "24 Nov, 15:42". */
export function formatRecorded(file: File) {
  if (!file.lastModified) return "";
  return new Date(file.lastModified).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
