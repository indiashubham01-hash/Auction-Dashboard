"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type {
  AuctionSnapshot,
  AuthSessionUser,
  BattingStyle,
  BowlingStyle,
  PlayerBuildingOption,
  PlayerRecord,
  PlayerRole,
  PlayerStatus,
} from "./auction-types";
import { getSupabaseBrowserClient } from "./supabase";

interface AuctionContextValue {
  snapshot: AuctionSnapshot | null;
  loading: boolean;
  connected: boolean;
  error: string | null;
  user: AuthSessionUser | null;
  authReady: boolean;
  refreshSnapshot: (overrideScope?: "public" | "admin", useSig?: boolean) => Promise<void>;
  refreshAuth: () => Promise<AuthSessionUser | null>;
  login: (params: {
    role: "admin" | "bidder";
    username: string;
    password: string;
  }) => Promise<AuthSessionUser>;
  logout: () => Promise<void>;
  registerPlayer: (payload: {
    full_name: string;
    photo_data_url: string;
    role: PlayerRole;
    batting_style: BattingStyle;
    bowling_style: BowlingStyle;
    building: PlayerBuildingOption;
    room_number: string;
    phone_number: string;
    bio?: string;
    autoApprove?: boolean;
  }) => Promise<PlayerRecord>;
  adminUpdatePlayer: (
    playerId: string,
    patch: {
      full_name?: string;
      role?: PlayerRole;
      batting_style?: BattingStyle;
      bowling_style?: BowlingStyle;
      building?: PlayerBuildingOption;
      room_number?: string;
      phone_number?: string;
      bio?: string;
      status?: PlayerStatus;
      photo_data_url?: string;
    }
  ) => Promise<PlayerRecord>;
  adminDeletePlayer: (playerId: string) => Promise<{
    deletedName: string;
    refundedTeamId: string | null;
    refundedAmount: number;
  }>;
  placeBid: (teamId?: string) => Promise<{ amount: number; teamId: string }>;
  adminAction: (payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

const AuctionContext = createContext<AuctionContextValue | null>(null);

function broadcastSync() {
  if (typeof window === "undefined") return;
  try {
    const ch = new BroadcastChannel("mlv-auction-sync");
    ch.postMessage({ ts: Date.now() });
    ch.close();
  } catch {}
}

export function AuctionProvider({
  children,
  scope = "public",
}: {
  children: React.ReactNode;
  scope?: "public" | "admin";
}) {
  const [snapshot, setSnapshot] = useState<AuctionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const sigRef = useRef<string>("");
  const [backendKind, setBackendKind] = useState<string | null>(null);
  const [sessionState, setSessionState] = useState<string | null>(null);

  const refreshAuth = useCallback(async (): Promise<AuthSessionUser | null> => {
    try {
      const res = await fetch("/api/auth/login", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setAuthReady(true);
        return null;
      }
      const data = await res.json();
      setUser(data.user || null);
      setAuthReady(true);
      return data.user || null;
    } catch {
      setAuthReady(true);
      return null;
    }
  }, []);

  const refreshSnapshot = useCallback(
    async (overrideScope?: "public" | "admin", useSig = false) => {
      const effective = overrideScope ?? scopeRef.current;
      if (overrideScope && overrideScope !== scopeRef.current) {
        sigRef.current = "";
      }
      try {
        const sigQuery =
          useSig && sigRef.current ? `&sig=${encodeURIComponent(sigRef.current)}` : "";
        const res = await fetch(`/api/auction/state?scope=${effective}${sigQuery}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to fetch auction state");
        if (data?.unchanged) {
          if (typeof data.sig === "string") sigRef.current = data.sig;
          setConnected(true);
          setError(null);
          return;
        }
        if (typeof data?.sig === "string") {
          sigRef.current = data.sig;
        }
        setSnapshot(data);
        setBackendKind(typeof data?.backend === "string" ? data.backend : null);
        setSessionState(data?.session?.state ? String(data.session.state) : null);
        setConnected(true);
        setError(null);
      } catch (err) {
        sigRef.current = "";
        setConnected(false);
        setError(err instanceof Error ? err.message : "Sync failed");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    sigRef.current = "";
    void refreshAuth();
    void refreshSnapshot(scope, false);

    // 1. BroadcastChannel subscription (zero-latency same-browser multi-tab fallback)
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("mlv-auction-sync");
      bc.onmessage = () => {
        void refreshSnapshot(undefined, true);
      };
    } catch {}

    // 2. Optional Supabase Realtime Postgres Changes subscription
    const sb = getSupabaseBrowserClient();
    const channel = sb
      ? sb
          .channel("mlv-live-auction")
          .on("postgres_changes", { event: "*", schema: "public", table: "auction_sessions" }, () => {
            void refreshSnapshot(undefined, true);
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "bids" }, () => {
            void refreshSnapshot(undefined, true);
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "players" }, () => {
            void refreshSnapshot(undefined, true);
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, () => {
            void refreshSnapshot(undefined, true);
          })
          .subscribe()
      : null;

    return () => {
      bc?.close();
      if (channel && sb) {
        void sb.removeChannel(channel);
      }
    };
  }, [refreshAuth, refreshSnapshot, scope]);

  // 3. Server-Sent Events ONLY for single-node SQLite mode (avoids 300s serverless timeouts on Vercel)
  useEffect(() => {
    if (backendKind !== "sqlite") return;
    const es = new EventSource("/api/auction/stream");
    es.addEventListener("connected", () => setConnected(true));
    es.addEventListener("auction_update", () => {
      void refreshSnapshot(undefined, true);
    });
    es.onerror = () => {
      setConnected(false);
    };
    return () => {
      es.close();
    };
  }, [backendKind, refreshSnapshot]);

  // 4. Adaptive lightweight ?sig= poll (4s during LIVE bidding, 10s when IDLE/PAUSED/COMPLETED)
  useEffect(() => {
    const delayMs = sessionState === "LIVE" ? 4000 : 10000;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshSnapshot(undefined, true);
      }
    }, delayMs);

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshSnapshot(undefined, true);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    return () => {
      clearInterval(interval);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [refreshSnapshot, sessionState]);

  const login = useCallback(
    async (params: { role: "admin" | "bidder"; username: string; password: string }) => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid credentials");
      setUser(data.user);
      await refreshSnapshot(data.user.role === "admin" ? "admin" : scopeRef.current);
      return data.user as AuthSessionUser;
    },
    [refreshSnapshot]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/login", { method: "DELETE" });
    setUser(null);
    await refreshSnapshot("public");
  }, [refreshSnapshot]);

  const registerPlayer = useCallback(
    async (payload: {
      full_name: string;
      photo_data_url: string;
      role: PlayerRole;
      batting_style: BattingStyle;
      bowling_style: BowlingStyle;
      building: PlayerBuildingOption;
      room_number: string;
      phone_number: string;
      bio?: string;
      autoApprove?: boolean;
    }) => {
      const res = await fetch("/api/players/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      broadcastSync();
      await refreshSnapshot();
      return data.player as PlayerRecord;
    },
    [refreshSnapshot]
  );

  const adminUpdatePlayer = useCallback(
    async (
      playerId: string,
      patch: {
        full_name?: string;
        role?: PlayerRole;
        batting_style?: BattingStyle;
        bowling_style?: BowlingStyle;
        building?: PlayerBuildingOption;
        room_number?: string;
        phone_number?: string;
        bio?: string;
        status?: PlayerStatus;
        photo_data_url?: string;
      }
    ) => {
      const res = await fetch(`/api/players/${encodeURIComponent(playerId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Player update failed");
      broadcastSync();
      await refreshSnapshot();
      return data.player as PlayerRecord;
    },
    [refreshSnapshot]
  );

  const adminDeletePlayer = useCallback(
    async (playerId: string) => {
      const res = await fetch(`/api/players/${encodeURIComponent(playerId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Player deletion failed");
      broadcastSync();
      await refreshSnapshot();
      return {
        deletedName: String(data.deletedName || "Player"),
        refundedTeamId: data.refundedTeamId ? String(data.refundedTeamId) : null,
        refundedAmount: Number(data.refundedAmount || 0),
      };
    },
    [refreshSnapshot]
  );

  const placeBid = useCallback(
    async (teamId?: string) => {
      const res = await fetch("/api/auction/bid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bid rejected");
      broadcastSync();
      await refreshSnapshot();
      return { amount: Number(data.amount), teamId: String(data.teamId) };
    },
    [refreshSnapshot]
  );

  const adminAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/auction/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Admin action failed");
      broadcastSync();
      await refreshSnapshot();
      return data as Record<string, unknown>;
    },
    [refreshSnapshot]
  );

  return (
    <AuctionContext.Provider
      value={{
        snapshot,
        loading,
        connected,
        error,
        user,
        authReady,
        refreshSnapshot,
        refreshAuth,
        login,
        logout,
        registerPlayer,
        adminUpdatePlayer,
        adminDeletePlayer,
        placeBid,
        adminAction,
      }}
    >
      {children}
    </AuctionContext.Provider>
  );
}

export function useAuction(): AuctionContextValue {
  const ctx = useContext(AuctionContext);
  if (!ctx) throw new Error("useAuction must be used inside <AuctionProvider>");
  return ctx;
}
