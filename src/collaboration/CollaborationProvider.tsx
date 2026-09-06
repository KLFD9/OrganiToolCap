import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useOrgChartStore } from "../store/useOrgChartStore";
import {
  buildCollaborationUrl,
  createCollaborationInvite,
  parseCollaborationInvite,
  removeCollaborationInviteFromUrl,
  type CollaborationInvite,
} from "../lib/collaborationLink";
import type {
  CollaborationCursor,
  CollaborationParticipant,
  CollaborationRuntime,
  CollaborationTransport,
} from "../lib/collaborationRuntime";
import {
  CollaborationContext,
  type CollaborationContextValue,
  type CollaborationStatus,
} from "./CollaborationContext";
import { resolveCollaborationConnectionState } from "../lib/collaborationStatus";
import {
  forgetCollaborationSession,
  loadRecentCollaborationSessions,
  rememberCollaborationSession,
} from "../lib/collaborationRecents";
const PARTICIPANT_COLORS = ["#6D4AAE", "#2563EB", "#059669", "#D97706", "#DB2777", "#0891B2"];
const DOCUMENT_KEYS = ["meta", "templateId", "theme", "nodes", "edges", "layout", "frames"] as const;
const CONNECTION_TIMEOUT_MS = 12_000;
const DISCONNECTION_GRACE_MS = 2_000;

function initialTransport(): CollaborationTransport {
  return {
    signaling: "public",
    signalingConnected: false,
    ignoredConfiguredSignaling: Boolean(import.meta.env.VITE_COLLAB_SIGNALING_URLS?.trim()),
    turn:
      import.meta.env.VITE_COLLAB_TURN_CREDENTIALS_URL?.trim() ||
      import.meta.env.VITE_COLLAB_ICE_SERVERS_JSON?.trim()
        ? "unavailable"
        : "not-configured",
  };
}

function randomParticipantColor(): string {
  const index = crypto.getRandomValues(new Uint8Array(1))[0] % PARTICIPANT_COLORS.length;
  return PARTICIPANT_COLORS[index];
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 40);
}

function documentChanged(
  current: ReturnType<typeof useOrgChartStore.getState>,
  previous: ReturnType<typeof useOrgChartStore.getState>,
): boolean {
  return DOCUMENT_KEYS.some((key) => current[key] !== previous[key]);
}

export function CollaborationProvider({ children }: { children: ReactNode }) {
  const runtimeRef = useRef<CollaborationRuntime | null>(null);
  const publishTimerRef = useRef<number | null>(null);
  const applyingRemoteRef = useRef(false);
  const resetFileHandleOnNextRemoteRef = useRef(false);
  const pendingCursorRef = useRef<CollaborationCursor | null>(null);
  const cursorFrameRef = useRef<number | null>(null);
  const connectionTimerRef = useRef<number | null>(null);
  const disconnectionTimerRef = useRef<number | null>(null);
  const connectedRef = useRef(false);
  const everConnectedRef = useRef(false);
  const documentReadyRef = useRef(false);

  const [status, setStatus] = useState<CollaborationStatus>("idle");
  const [connected, setConnected] = useState(false);
  const [everConnected, setEverConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  const [participants, setParticipants] = useState<CollaborationParticipant[]>([]);
  const [documentReady, setDocumentReady] = useState(false);
  const [invite, setInvite] = useState<CollaborationInvite | undefined>(() =>
    typeof window === "undefined" ? undefined : parseCollaborationInvite(),
  );
  const [shareUrl, setShareUrl] = useState<string>();
  const [dialogOpen, setDialogOpen] = useState(() => Boolean(invite));
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [isHost, setIsHost] = useState(false);
  const [transport, setTransport] = useState<CollaborationTransport>(initialTransport);
  const [recentSessions, setRecentSessions] = useState(() =>
    typeof window === "undefined"
      ? []
      : loadRecentCollaborationSessions(window.localStorage),
  );
  const selectedNodeIds = useOrgChartStore((state) => state.selectedNodeIds);

  useEffect(() => {
    return useOrgChartStore.subscribe((current, previous) => {
      if (!runtimeRef.current || applyingRemoteRef.current || !documentChanged(current, previous)) return;
      if (publishTimerRef.current !== null) window.clearTimeout(publishTimerRef.current);
      publishTimerRef.current = window.setTimeout(() => {
        publishTimerRef.current = null;
        runtimeRef.current?.publishFile(useOrgChartStore.getState().toFile());
      }, 80);
    });
  }, []);

  useEffect(() => {
    runtimeRef.current?.updatePresence({ selectedNodeIds });
  }, [selectedNodeIds]);

  const stopRuntime = useCallback(async () => {
    if (publishTimerRef.current !== null) {
      window.clearTimeout(publishTimerRef.current);
      publishTimerRef.current = null;
    }
    if (cursorFrameRef.current !== null) {
      window.cancelAnimationFrame(cursorFrameRef.current);
      cursorFrameRef.current = null;
    }
    if (connectionTimerRef.current !== null) {
      window.clearTimeout(connectionTimerRef.current);
      connectionTimerRef.current = null;
    }
    if (disconnectionTimerRef.current !== null) {
      window.clearTimeout(disconnectionTimerRef.current);
      disconnectionTimerRef.current = null;
    }
    const runtime = runtimeRef.current;
    runtimeRef.current = null;
    if (runtime) await runtime.destroy();
  }, []);

  useEffect(() => () => void stopRuntime(), [stopRuntime]);

  const beginSession = useCallback(
    async (sessionInvite: CollaborationInvite, rawName: string, host: boolean) => {
      const name = normalizeName(rawName);
      if (!name) {
        setError("Saisissez votre prénom ou un pseudonyme.");
        return;
      }

      setStatus("starting");
      setError(undefined);
      setNotice(undefined);
      setConnected(false);
      connectedRef.current = false;
      setEverConnected(false);
      everConnectedRef.current = false;
      setDocumentReady(host);
      documentReadyRef.current = host;
      setIsHost(host);
      resetFileHandleOnNextRemoteRef.current = !host;
      try {
        localStorage.setItem("collaboration-display-name", name);
      } catch {
        // Le mode privé peut bloquer le stockage local sans bloquer la session.
      }
      const sessionOpenedAt = Date.now();
      let lastRememberedTitle = "";
      const rememberSession = (title: string) => {
        const normalizedTitle = title.trim() || "Session collaborative";
        if (normalizedTitle === lastRememberedTitle) return;
        lastRememberedTitle = normalizedTitle;
        setRecentSessions(
          rememberCollaborationSession(window.localStorage, {
            invite: sessionInvite,
            title: normalizedTitle,
            displayName: name,
            lastOpenedAt: sessionOpenedAt,
          }),
        );
      };

      try {
        await stopRuntime();
        const { createCollaborationRuntime } = await import("../lib/collaborationRuntime");
        const runtime = await createCollaborationRuntime({
          invite: sessionInvite,
          user: { name, color: randomParticipantColor() },
          initialFile: host ? useOrgChartStore.getState().toFile() : undefined,
          onRemoteFile: (file) => {
            applyingRemoteRef.current = true;
            useOrgChartStore
              .getState()
              .applyCollaborativeFile(file, resetFileHandleOnNextRemoteRef.current);
            resetFileHandleOnNextRemoteRef.current = false;
            applyingRemoteRef.current = false;
            rememberSession(file.meta.title);
          },
          onParticipants: setParticipants,
          onPeers: setPeerCount,
          onConnection: (value) => {
            if (value) {
              if (disconnectionTimerRef.current !== null) {
                window.clearTimeout(disconnectionTimerRef.current);
                disconnectionTimerRef.current = null;
              }
              connectedRef.current = true;
              everConnectedRef.current = true;
              setConnected(true);
              setEverConnected(true);
              if (documentReadyRef.current) setNotice(undefined);
              return;
            }
            if (!everConnectedRef.current) {
              connectedRef.current = false;
              setConnected(false);
              return;
            }
            if (disconnectionTimerRef.current !== null) return;
            disconnectionTimerRef.current = window.setTimeout(() => {
              disconnectionTimerRef.current = null;
              connectedRef.current = false;
              setConnected(false);
              setNotice(
                "Connexion interrompue. La reconnexion est automatique et votre travail reste conservé localement.",
              );
            }, DISCONNECTION_GRACE_MS);
          },
          onTransport: setTransport,
          onDocumentReady: () => {
            documentReadyRef.current = true;
            setDocumentReady(true);
            setNotice(undefined);
          },
        });
        runtimeRef.current = runtime;
        rememberSession(useOrgChartStore.getState().meta.title);
        setInvite(sessionInvite);
        const url = buildCollaborationUrl(sessionInvite);
        setShareUrl(url);
        window.history.replaceState(null, "", url);
        setStatus("active");
        connectionTimerRef.current = window.setTimeout(() => {
          connectionTimerRef.current = null;
          if (!connectedRef.current) {
            setNotice(
              "Le relais de connexion ne répond pas. Vérifiez le réseau puis réessayez ; le document local reste intact.",
            );
          } else if (!host && !documentReadyRef.current) {
            setNotice(
              "Connexion établie, mais l’organisateur n’est pas encore présent sur cette session.",
            );
          }
        }, CONNECTION_TIMEOUT_MS);
      } catch (sessionError) {
        console.error(sessionError);
        setStatus("error");
        const detail = sessionError instanceof Error ? sessionError.message : "";
        setError(
          detail
            ? `La session collaborative n’a pas pu démarrer : ${detail}`
            : "La session collaborative n’a pas pu démarrer. Vérifiez votre connexion.",
        );
      }
    },
    [stopRuntime],
  );

  const startSession = useCallback(
    async (name: string) => beginSession(createCollaborationInvite(), name, true),
    [beginSession],
  );

  const joinSession = useCallback(
    async (name: string) => {
      const invitation = invite ?? parseCollaborationInvite();
      if (!invitation) {
        setError("Ce lien de collaboration est incomplet ou invalide.");
        return;
      }
      await beginSession(invitation, name, false);
    },
    [beginSession, invite],
  );

  const leaveSession = useCallback(async () => {
    await stopRuntime();
    setStatus("idle");
    setConnected(false);
    connectedRef.current = false;
    setEverConnected(false);
    everConnectedRef.current = false;
    setPeerCount(0);
    setParticipants([]);
    setDocumentReady(false);
    documentReadyRef.current = false;
    setShareUrl(undefined);
    setInvite(undefined);
    setIsHost(false);
    setTransport(initialTransport());
    setError(undefined);
    setNotice(undefined);
    window.history.replaceState(null, "", removeCollaborationInviteFromUrl());
  }, [stopRuntime]);

  const updateCursor = useCallback((cursor: CollaborationCursor | null) => {
    pendingCursorRef.current = cursor;
    if (cursorFrameRef.current !== null) return;
    cursorFrameRef.current = window.requestAnimationFrame(() => {
      cursorFrameRef.current = null;
      runtimeRef.current?.updatePresence({ cursor: pendingCursorRef.current });
    });
  }, []);

  const updateEditingNode = useCallback((nodeId: string | null) => {
    runtimeRef.current?.updatePresence({ editingNodeId: nodeId });
  }, []);

  const openDialog = useCallback(() => {
    setRecentSessions(loadRecentCollaborationSessions(window.localStorage));
    setDialogOpen(true);
  }, []);

  const forgetRecentSession = useCallback((sessionInvite: CollaborationInvite) => {
    setRecentSessions(
      forgetCollaborationSession(window.localStorage, sessionInvite),
    );
  }, []);

  const prepareRecentSession = useCallback((sessionInvite: CollaborationInvite) => {
    setStatus("idle");
    setInvite(sessionInvite);
    setShareUrl(buildCollaborationUrl(sessionInvite));
    setError(undefined);
    setNotice(undefined);
    setDialogOpen(true);
    window.history.replaceState(null, "", buildCollaborationUrl(sessionInvite));
  }, []);

  const cancelPendingSession = useCallback(() => {
    setStatus("idle");
    setInvite(undefined);
    setShareUrl(undefined);
    setError(undefined);
    setNotice(undefined);
    setRecentSessions(loadRecentCollaborationSessions(window.localStorage));
    window.history.replaceState(null, "", removeCollaborationInviteFromUrl());
  }, []);

  const value = useMemo<CollaborationContextValue>(
    () => ({
      status,
      connectionState: resolveCollaborationConnectionState(
        status,
        connected,
        everConnected,
      ),
      connected,
      peerCount,
      participants,
      documentReady,
      shareUrl,
      invitationAvailable: Boolean(invite) && status === "idle",
      dialogOpen,
      error,
      notice,
      isHost,
      transport,
      recentSessions,
      openDialog,
      closeDialog: () => setDialogOpen(false),
      startSession,
      joinSession,
      prepareRecentSession,
      cancelPendingSession,
      forgetRecentSession,
      leaveSession,
      updateCursor,
      updateEditingNode,
    }),
    [
      status,
      everConnected,
      connected,
      peerCount,
      participants,
      documentReady,
      shareUrl,
      invite,
      dialogOpen,
      error,
      notice,
      isHost,
      transport,
      recentSessions,
      openDialog,
      startSession,
      joinSession,
      prepareRecentSession,
      cancelPendingSession,
      forgetRecentSession,
      leaveSession,
      updateCursor,
      updateEditingNode,
    ],
  );

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
}
