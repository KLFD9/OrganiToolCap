import { createContext, useContext } from "react";
import type {
  CollaborationCursor,
  CollaborationParticipant,
  CollaborationTransport,
} from "../lib/collaborationRuntime";
import type { CollaborationConnectionState } from "../lib/collaborationStatus";
import type { CollaborationInvite } from "../lib/collaborationLink";
import type { RecentCollaborationSession } from "../lib/collaborationRecents";

export type CollaborationStatus = "idle" | "starting" | "active" | "error";

export interface CollaborationContextValue {
  status: CollaborationStatus;
  connectionState: CollaborationConnectionState;
  connected: boolean;
  peerCount: number;
  participants: CollaborationParticipant[];
  documentReady: boolean;
  shareUrl?: string;
  invitationAvailable: boolean;
  dialogOpen: boolean;
  error?: string;
  notice?: string;
  isHost: boolean;
  transport: CollaborationTransport;
  recentSessions: RecentCollaborationSession[];
  openDialog: () => void;
  closeDialog: () => void;
  startSession: (name: string) => Promise<void>;
  joinSession: (name: string) => Promise<void>;
  prepareRecentSession: (invite: CollaborationInvite) => void;
  cancelPendingSession: () => void;
  forgetRecentSession: (invite: CollaborationInvite) => void;
  leaveSession: () => Promise<void>;
  updateCursor: (cursor: CollaborationCursor | null) => void;
  updateEditingNode: (nodeId: string | null) => void;
}

export const CollaborationContext = createContext<CollaborationContextValue | null>(null);

export function useCollaboration(): CollaborationContextValue {
  const value = useContext(CollaborationContext);
  if (!value) throw new Error("useCollaboration doit être utilisé dans CollaborationProvider.");
  return value;
}

export function defaultCollaborationName(): string {
  try {
    return localStorage.getItem("collaboration-display-name") ?? "";
  } catch {
    return "";
  }
}
