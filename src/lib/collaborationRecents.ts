import {
  parseCollaborationInvite,
  type CollaborationInvite,
} from "./collaborationLink";

const STORAGE_KEY = "collaboration-recent-sessions-v1";
const MAX_RECENT_SESSIONS = 5;
const RECENT_SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "getItem" | "setItem">;

export interface RecentCollaborationSession {
  invite: CollaborationInvite;
  title: string;
  displayName: string;
  lastOpenedAt: number;
}

function sessionKey(invite: CollaborationInvite): string {
  return `${invite.roomId}.${invite.secret}`;
}

function safeText(value: unknown, maximumLength: number): string {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, maximumLength)
    : "";
}

function normalizeRecentSession(
  value: unknown,
  now: number,
): RecentCollaborationSession | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Partial<RecentCollaborationSession>;
  const roomId = safeText(candidate.invite?.roomId, 128);
  const secret = safeText(candidate.invite?.secret, 128);
  const invite = parseCollaborationInvite(`#session=${roomId}.${secret}`);
  if (!invite) return undefined;

  const lastOpenedAt = candidate.lastOpenedAt;
  if (
    typeof lastOpenedAt !== "number" ||
    !Number.isFinite(lastOpenedAt) ||
    lastOpenedAt > now + 5 * 60 * 1000 ||
    now - lastOpenedAt > RECENT_SESSION_MAX_AGE_MS
  ) {
    return undefined;
  }

  return {
    invite,
    title: safeText(candidate.title, 120) || "Session collaborative",
    displayName: safeText(candidate.displayName, 40),
    lastOpenedAt,
  };
}

export function loadRecentCollaborationSessions(
  storage: ReadableStorage,
  now = Date.now(),
): RecentCollaborationSession[] {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];

    const unique = new Map<string, RecentCollaborationSession>();
    for (const item of parsed) {
      const session = normalizeRecentSession(item, now);
      if (!session) continue;
      const key = sessionKey(session.invite);
      const previous = unique.get(key);
      if (!previous || session.lastOpenedAt > previous.lastOpenedAt) {
        unique.set(key, session);
      }
    }

    return Array.from(unique.values())
      .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      .slice(0, MAX_RECENT_SESSIONS);
  } catch {
    return [];
  }
}

export function rememberCollaborationSession(
  storage: WritableStorage,
  session: RecentCollaborationSession,
): RecentCollaborationSession[] {
  const now = session.lastOpenedAt;
  const normalized = normalizeRecentSession(session, now);
  if (!normalized) return loadRecentCollaborationSessions(storage, now);

  const sessions = [
    normalized,
    ...loadRecentCollaborationSessions(storage, now).filter(
      (item) => sessionKey(item.invite) !== sessionKey(normalized.invite),
    ),
  ].slice(0, MAX_RECENT_SESSIONS);

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Le stockage local peut être désactivé : la session active continue.
  }
  return sessions;
}

export function forgetCollaborationSession(
  storage: WritableStorage,
  invite: CollaborationInvite,
  now = Date.now(),
): RecentCollaborationSession[] {
  const key = sessionKey(invite);
  const sessions = loadRecentCollaborationSessions(storage, now).filter(
    (item) => sessionKey(item.invite) !== key,
  );
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // L'oubli reste sans effet si le stockage local est indisponible.
  }
  return sessions;
}

