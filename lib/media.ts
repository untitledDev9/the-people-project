const isCloudinary = (url: string) => url.includes("res.cloudinary.com") && url.includes("/upload/");

/** Inserts Cloudinary delivery transforms (auto format and quality, max width) into an upload URL. */
export function optimize(url: string | null | undefined, width = 800): string | null {
  if (!url) return null;
  if (!isCloudinary(url)) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

/** Poster frame for a Cloudinary video. */
export function videoPoster(url: string | null | undefined, width = 800): string | null {
  if (!url || !isCloudinary(url)) return null;
  return url.replace("/upload/", `/upload/so_1,f_jpg,q_auto,c_limit,w_${width}/`).replace(/\.\w+$/, ".jpg");
}

/** Uploads shrunk to a web-ready MP4 before they were stored (see signUpload on the server). */
const isCompressed = (url: string) => url.includes("/5000-people/videos/c/");

/** Uploads stored untouched (for social posting), with a smaller web copy made alongside. */
const isOriginal = (url: string) => url.includes("/5000-people/videos/o/");
/** Must match WEB_COPY on the server (services/mediaService.ts). */
const WEB_COPY = "c_limit,w_1280,h_1280,f_mp4,vc_h264,q_auto";

/**
 * Sources to try in order: a web-safe H.264 MP4 (iPhone HEVC .mov will not play in every browser),
 * then the original upload. Non-Cloudinary URLs (demo clips) are returned as they are.
 */
export function videoSources(url: string | null | undefined): { src: string; type?: string }[] {
  if (!url) return [];
  if (!isCloudinary(url)) return [{ src: url }];
  // Asking for a converted copy of these would only store the same video twice.
  if (isCompressed(url)) return [{ src: url, type: "video/mp4" }];
  const transform = isOriginal(url) ? WEB_COPY : "f_mp4,vc_h264,q_auto";
  const h264 = url.replace("/upload/", `/upload/${transform}/`).replace(/\.\w+$/, ".mp4");
  return h264 === url ? [{ src: url }] : [{ src: h264, type: "video/mp4" }, { src: url }];
}
