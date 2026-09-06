import { describe, expect, it } from "vitest";
import type { CollaborationInvite } from "./collaborationLink";
import {
  forgetCollaborationSession,
  loadRecentCollaborationSessions,
  rememberCollaborationSession,
} from "./collaborationRecents";

function createStorage(initial?: string): Storage {
  const values = new Map<string, string>();
  if (initial !== undefined) {
    values.set("collaboration-recent-sessions-v1", initial);
  }
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

function invite(seed: string): CollaborationInvite {
  return {
    roomId: seed.repeat(16).slice(0, 16),
    secret: seed.toUpperCase().repeat(32).slice(0, 32),
  };
}

describe("collaborationRecents", () => {
  it("conserve cinq sessions valides, récentes et sans doublon", () => {
    const storage = createStorage();
    const now = Date.UTC(2026, 6, 27);

    for (const [index, seed] of ["a", "b", "c", "d", "e", "f"].entries()) {
      rememberCollaborationSession(storage, {
        invite: invite(seed),
        title: `  Équipe   ${seed}  `,
        displayName: " Camille ",
        lastOpenedAt: now + index,
      });
    }
    rememberCollaborationSession(storage, {
      invite: invite("d"),
      title: "Équipe Direction",
      displayName: "Camille",
      lastOpenedAt: now + 10,
    });

    const sessions = loadRecentCollaborationSessions(storage, now + 10);
    expect(sessions).toHaveLength(5);
    expect(sessions[0]).toMatchObject({
      invite: invite("d"),
      title: "Équipe Direction",
      displayName: "Camille",
    });
    expect(sessions.filter((session) => session.invite.roomId === invite("d").roomId)).toHaveLength(1);
    expect(sessions.some((session) => session.invite.roomId === invite("a").roomId)).toBe(false);
  });

  it("ignore les entrées invalides, futures ou âgées de plus de 30 jours", () => {
    const now = Date.UTC(2026, 6, 27);
    const storage = createStorage(JSON.stringify([
      {
        invite: invite("a"),
        title: "Valide",
        displayName: "",
        lastOpenedAt: now,
      },
      {
        invite: { roomId: "court", secret: "court" },
        title: "Invalide",
        lastOpenedAt: now,
      },
      {
        invite: invite("b"),
        title: "Ancienne",
        lastOpenedAt: now - 31 * 24 * 60 * 60 * 1000,
      },
      {
        invite: invite("c"),
        title: "Future",
        lastOpenedAt: now + 10 * 60 * 1000,
      },
    ]));

    expect(loadRecentCollaborationSessions(storage, now)).toEqual([
      expect.objectContaining({ title: "Valide" }),
    ]);
  });

  it("oublie uniquement le lien demandé", () => {
    const storage = createStorage();
    const now = Date.UTC(2026, 6, 27);
    for (const seed of ["a", "b"]) {
      rememberCollaborationSession(storage, {
        invite: invite(seed),
        title: seed,
        displayName: "",
        lastOpenedAt: now,
      });
    }

    const remaining = forgetCollaborationSession(storage, invite("a"), now);
    expect(remaining.map((session) => session.invite)).toEqual([invite("b")]);
  });

  it("reste utilisable lorsque le stockage local est corrompu ou bloqué", () => {
    const blocked = {
      getItem: () => "{cassé",
      setItem: () => {
        throw new Error("quota");
      },
    };

    expect(loadRecentCollaborationSessions(blocked)).toEqual([]);
    expect(rememberCollaborationSession(blocked, {
      invite: invite("a"),
      title: "Équipe",
      displayName: "Camille",
      lastOpenedAt: Date.now(),
    })).toHaveLength(1);
  });
});
