"use client";

import { useEffect, useRef } from "react";
import * as signalR from "@microsoft/signalr";

export interface TeamFormationRealtimeEvent {
  eventType: string;
  teamId?: string;
  invitationId?: string;
  requestId?: string;
  status?: string;
  currentMemberCount?: number;
  maxTeamSize?: number;
  occurredAtUtc?: string;
}

export function useTeamFormationRealtime(
  onEvent: (evt: TeamFormationRealtimeEvent) => void,
  onReconnected?: () => void,
  enabled = true
) {
  const onEventRef = useRef(onEvent);
  const onReconnectedRef = useRef(onReconnected);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onReconnectedRef.current = onReconnected;
  }, [onReconnected]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let disposed = false;
    let connection: signalR.HubConnection | null = null;
    let startPromise: Promise<void> | null = null;

    const connect = async () => {
      try {
        const res = await fetch("/api/auth/ws-token", { cache: "no-store" });
        if (!res.ok || disposed) return;
        const data = (await res.json()) as { authenticated?: boolean; token?: string; hubUrl?: string };
        if (!data.authenticated || !data.token || !data.hubUrl || disposed) return;

        connection = new signalR.HubConnectionBuilder()
          .withUrl(data.hubUrl, {
            accessTokenFactory: async () => {
              const r = await fetch("/api/auth/ws-token", { cache: "no-store" }).catch(() => null);
              if (r?.ok) {
                const j = (await r.json()) as { token?: string };
                if (j.token) return j.token;
              }
              return data.token!;
            },
          })
          .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
          .configureLogging(signalR.LogLevel.None)
          .build();

        connection.on("TeamFormationEvent", (evt: TeamFormationRealtimeEvent) => {
          if (!disposed) {
            onEventRef.current(evt);
          }
        });

        connection.onreconnected(() => {
          if (!disposed) {
            onReconnectedRef.current?.();
          }
        });

        if (disposed) return;
        startPromise = connection.start();
        await startPromise;
        if (disposed) {
          await connection.stop().catch(() => {});
        }
      } catch {
        // Silent fallback: normal API calls remain functional if WebSocket is unavailable
      }
    };

    const timer = window.setTimeout(() => {
      if (!disposed) void connect();
    }, 50);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      const conn = connection;
      if (conn) {
        Promise.resolve(startPromise)
          .catch(() => {})
          .finally(() => {
            conn.stop().catch(() => {});
          });
      }
    };
  }, [enabled]);
}
