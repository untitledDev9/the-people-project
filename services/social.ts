import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ActivityItem,
  JobAction,
  Platform,
  Playbook,
  PublishingJob,
  SocialAccount,
  SocialOverview,
  SocialSettings,
  UnqueuedVideo,
} from "@/types/social";

const base = "/admin/social";

export const getOverview = () => api.get<SocialOverview>(`${base}/overview`).then((r) => r.data);
export const listJobs = (view: "queue" | "history", page: number) =>
  api.get<Paginated<PublishingJob>>(`${base}/jobs`, { params: { view, page, limit: 10 } }).then((r) => r.data);
export const listUnqueued = (page: number) =>
  api.get<Paginated<UnqueuedVideo>>(`${base}/unqueued`, { params: { page, limit: 20 } }).then((r) => r.data);
export const addJobs = (participantIds: string[]) =>
  api.post(`${base}/jobs`, { participantIds, mode: "queue" }).then((r) => r.data);
export const updateJob = (id: string, body: { captions?: Partial<Record<Platform, string>>; platforms?: Platform[] }) =>
  api.patch(`${base}/jobs/${id}`, body).then((r) => r.data);
export const jobAction = (id: string, body: JobAction) => api.post(`${base}/jobs/${id}/action`, body).then((r) => r.data);
export const draftCaptions = (id: string, platforms: Platform[]) =>
  api
    .post<{ captions: Partial<Record<Platform, string>>; problems: Record<string, string> }>(`${base}/jobs/${id}/ai-captions`, { platforms })
    .then((r) => r.data);
export const researchJob = (id: string) =>
  api.post<{ at: string; summary: string; changed: Platform[]; compared: number; error: string }>(`${base}/jobs/${id}/research`).then((r) => r.data);
export const refreshPlaybook = () => api.post<{ playbook: Playbook | null }>(`${base}/ai/playbook/refresh`).then((r) => r.data.playbook);
export const rewriteWaiting = () => api.post<{ total: number }>(`${base}/ai/rewrite-waiting`).then((r) => r.data);
export const retryPost = (id: string) => api.post(`${base}/posts/${id}/retry`).then((r) => r.data);
export const repostPost = (id: string) => api.post(`${base}/posts/${id}/repost`).then((r) => r.data);
export const resolvePost = (id: string, url: string) => api.post(`${base}/posts/${id}/resolve`, { url }).then((r) => r.data);
export const getSettings = () => api.get<SocialSettings>(`${base}/settings`).then((r) => r.data);
export const updateSettings = (body: Partial<SocialSettings>) =>
  api.put<SocialSettings>(`${base}/settings`, body).then((r) => r.data);
export const listAccounts = () => api.get<{ items: SocialAccount[] }>(`${base}/accounts`).then((r) => r.data.items);
export const startConnect = (platform: Platform) =>
  api.post<{ url: string }>(`${base}/connect/${platform}/start`).then((r) => r.data.url);
export const catchUpPlatform = (platform: Platform) =>
  api.post<{ added: number; spreadOverMinutes: number }>(`${base}/accounts/${platform}/catch-up`, {}).then((r) => r.data);
export const skipPlatform = (platform: Platform) =>
  api.post<{ cancelled: number }>(`${base}/accounts/${platform}/skip`).then((r) => r.data);
export const disconnectAccount = (platform: Platform) => api.delete(`${base}/accounts/${platform}`).then((r) => r.data);

/** Videos that went live (and posts that need attention) since the moment given. */
export const getActivity = (since: string | null) =>
  api
    .get<{ now: string; items: ActivityItem[] }>(`${base}/activity`, { params: since ? { since } : {} })
    .then((r) => r.data);
