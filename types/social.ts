export type Platform = "instagram" | "facebook" | "youtube" | "threads";

/**
 * The platforms offered in the dashboard. Facebook is parked until there is a Page to post to: to bring it
 * back, add "facebook" here and take it out of PARKED_PLATFORMS on the server.
 */
export const PLATFORMS: readonly Platform[] = ["instagram", "youtube", "threads"];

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
  /** What the AI did just before this video went out, if it has looked at it yet. */
  research: { at: string; summary: string; changed: Platform[]; compared: number; error: string } | null;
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
  /** Earlier videos each connected platform has no post for yet. */
  catchUp: Partial<Record<Platform, number>>;
  /** Posts waiting for a platform that is not connected. */
  waitingForConnection: Partial<Record<Platform, number>>;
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
  researchEnabled: boolean;
  researchLeadMinutes: number;
  /** Read only: what the AI has learned so far. */
  playbook: Playbook | null;
  /** Read only: whether the server has a Groq key. */
  aiConfigured: boolean;
  defaultPlatforms: Platform[];
  captionTemplates: Record<Platform, string>;
}

export interface Playbook {
  summary: string;
  rules: string[];
  avoid: string[];
  confidence: "low" | "medium" | "high";
  updatedAt: string;
  ownCount: number;
  outsideCount: number;
}

export type JobAction =
  | { action: "publish_now" | "queue" | "pause" | "resume" | "remove" }
  | { action: "schedule"; scheduledFor: string };

export interface ActivityItem {
  id: string;
  kind: "published" | "failed" | "reconnect" | "review";
  platform: Platform;
  number: number;
  name: string;
  url: string;
  at: string;
  message: string;
}
