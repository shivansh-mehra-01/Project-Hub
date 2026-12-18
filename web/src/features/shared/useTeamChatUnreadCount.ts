"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";

function parseUtcMs(iso?: string | null): number {
  if (!iso) return 0;
  const normalized = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function useTeamChatUnreadCount(teamId?: string | null, enabled = true): number {
  const queryClient = useQueryClient();
  const [storageVersion, setStorageVersion] = useState(0);

  const activityQuery = useQuery({
    queryKey: ["team-chat-activity", teamId],
    queryFn: () =>
      apiClient.get<{
        groupLastSentAtUtc: string | null;
        directLastSentAtBySender: Record<string, string>;
      }>(`/api/teams/${teamId}/chat/activity`),
    enabled: Boolean(enabled && teamId),
    retry: 1,
    refetchInterval: 20_000,
    staleTime: 5_000,
  });

  useTeamFormationRealtime(
    (evt) => {
      if (evt.eventType === "TeamChatMessage" && evt.teamId === teamId) {
        void queryClient.invalidateQueries({ queryKey: ["team-chat-activity", teamId] });
        setStorageVersion((v) => v + 1);
      }
    },
    undefined,
    Boolean(enabled && teamId)
  );

  useEffect(() => {
    const onSeenUpdate = () => queueMicrotask(() => setStorageVersion((v) => v + 1));
    window.addEventListener("collabex-chat-seen-updated", onSeenUpdate);
    window.addEventListener("storage", onSeenUpdate);
    return () => {
      window.removeEventListener("collabex-chat-seen-updated", onSeenUpdate);
      window.removeEventListener("storage", onSeenUpdate);
    };
  }, []);

  if (!teamId || !activityQuery.data) return 0;
  void storageVersion;

  let seenMap: Record<string, string> = {};
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`collabex-chat-seen:${teamId}`);
      seenMap = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      seenMap = {};
    }
  }

  let unreadThreads = 0;
  const { groupLastSentAtUtc, directLastSentAtBySender } = activityQuery.data;
  if (groupLastSentAtUtc && parseUtcMs(groupLastSentAtUtc) > parseUtcMs(seenMap.GROUP)) {
    unreadThreads += 1;
  }
  if (directLastSentAtBySender) {
    for (const [senderId, ts] of Object.entries(directLastSentAtBySender)) {
      if (ts && parseUtcMs(ts) > parseUtcMs(seenMap[senderId])) {
        unreadThreads += 1;
      }
    }
  }
  return unreadThreads;
}
