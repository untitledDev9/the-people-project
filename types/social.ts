export const PLATFORMS = ["instagram", "facebook", "youtube", "threads"] as const;
export type Platform = (typeof PLATFORMS)[number];

export type PostStatus =
  | "pending"
  | "queued"
  | "processing"
  | "publishing"
  | "published"
  | "failed"
  | "requires_reconnection"
  | "needs_review"
  | "cancelled";

export interface SocialPost {
  id: string;
  platform: Platform;
  status: PostStatus;
  caption: string;
  captionSource: "template" | "ai" | "manual";
  /** Present while a post is uploading or being processed by the platform. */
  stats: { views: number | null; likes: number | null; comments: number | null } | null;
  progress: { stage: "uploading" | "processing"; percent: number | null; bytesDone: number | null; bytesTotal: number | null } | null;
  url: string;
  publishedAt: string | null;
  nextAttemptAt: string;
  error: string;
}

export interface PublishingJob {
  id: string;
  number: number;
  name: string;
  videoUrl: string;
  portraitUrl: string | null;
  uploadedAt: string;
  mode: "queue" | "scheduled" | "now";
  releasedAt: string | null;
  /** The chosen time for a scheduled job, or the expected time for a queued one. */
  scheduledFor: string | null;
  paused: boolean;
  removed: boolean;
  note: string;
  posts: SocialPost[];
}

export interface UnqueuedVideo {
  id: string;
  number: number;
  name: string;
  videoUrl: string;
  eligible: boolean;
}

export interface SocialAccount {
  platform: Platform;
  label: string;
  /** False until the integration for this platform exists on the server. */
  available: boolean;
  missingConfig: string[];
  status: "connected" | "expired" | "invalid" | "disconnected";
  displayName: string;
  username: string;
  avatarUrl: string;
  error: string;
  connectedAt: string | null;
}

export interface SocialOverview {
  totalVideos: number;
  waiting: number;
  published: number;
  failed: number;
  accounts: SocialAccount[];
  paused: boolean;
  inStep: {
    enabled: boolean;
    maxBehind: number;
    /** True while new videos are waiting for a platform to catch up. */
    holding: boolean;
    behind: { platform: Platform; count: number; numbers: number[]; holdsQueue: boolean }[];
  };
  intervalMinutes: number;
  workerEnabled: boolean;
  ai: { configured: boolean; enabled: boolean; bulk: { running: boolean; done: number; total: number; error: string } };
  next: PublishingJob | null;
}

export interface SocialSettings {
  intervalMinutes: number;
  paused: boolean;
  autoEnqueue: boolean;
  holdMinutes: number;
  keepInStep: boolean;
  maxBehind: number;
  stepIgnore: Platform[];
  aiEnabled: boolean;
  aiBrief: string;
  /** Read only: whether the server has a Groq key. */
  aiConfigured: boolean;
  defaultPlatforms: Platform[];
  captionTemplates: Record<Platform, string>;
}

export type JobAction =
  | { action: "publish_now" | "queue" | "pause" | "resume" | "remove" }
  | { action: "schedule"; scheduledFor: string };
