"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Emoji, EmojiStyle, Theme, type EmojiClickData } from "emoji-picker-react";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), { ssr: false });
import {
  CheckCheck,
  Download,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/apiClient";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";
import { showToast } from "@/lib/toast";

export interface TeamChatParticipant {
  userId: string;
  fullName: string;
  roleLabel: string;
  avatarUrl?: string | null;
}

export interface TeamChatMessage {
  id: string;
  teamId: string;
  senderUserId: string;
  recipientUserId?: string | null;
  senderName: string;
  senderRoleLabel: string;
  isMine: boolean;
  message: string;
  sentAtUtc: string;
  isPinned?: boolean;
  pinnedAtUtc?: string | null;
  hasAttachment?: boolean;
  attachmentFileName?: string | null;
  attachmentContentType?: string | null;
  attachmentSizeBytes?: number | null;
  senderAvatarUrl?: string | null;
}

const QUICK_STARTERS = [
  "Hi! We've started working on our deliverables 🚀",
  "Could you please review our latest update? 📄",
  "Everything is on track for this week ✅",
];

const PLUS_ACTIONS = [
  { label: "Request Guide Review", text: "Hi Sir/Ma'am, could you please review our latest upload? 📄" },
  { label: "Share Weekly Update", text: "Weekly update: Completed current sprint tasks and pushed changes ✅" },
  { label: "Flag a Blocker", text: "Need quick guidance on a blocker we hit today ⚠️" },
];

function getShortRoleLabel(roleLabel: string): string {
  if (roleLabel === "Faculty Guide") return "Guide";
  if (roleLabel === "Team Lead") return "Lead";
  return "Member";
}

function getAvatarTone(roleLabel: string): string {
  if (roleLabel === "Faculty Guide") return "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xs";
  if (roleLabel === "Team Lead") return "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-xs";
  return "bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-xs";
}

function getRolePillTone(roleLabel: string): string {
  if (roleLabel === "Faculty Guide") return "bg-emerald-50 text-[#047857] border-emerald-200/80";
  if (roleLabel === "Team Lead") return "bg-amber-50 text-amber-700 border-amber-200/80";
  return "bg-slate-100 text-slate-600 border-slate-200/80";
}

const EMOJI_SPLIT_REGEX = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;

function emojiToUnified(emoji: string): string {
  return Array.from(emoji)
    .map((ch) => ch.codePointAt(0)?.toString(16))
    .filter((cp): cp is string => Boolean(cp && cp !== "fe0f"))
    .join("-");
}

function renderMessageWithAppleEmojis(text: string): React.ReactNode {
  const trimmed = text.trim();
  const nonEmojiText = trimmed.replace(EMOJI_SPLIT_REGEX, "").trim();
  const isEmojiOnly = trimmed.length > 0 && nonEmojiText.length === 0;
  const emojiSize = isEmojiOnly ? 32 : 18;
  const parts = text.split(EMOJI_SPLIT_REGEX);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (/\p{Extended_Pictographic}/u.test(part)) {
      const unified = emojiToUnified(part);
      return (
        <span key={`${unified}-${idx}`} className="inline-flex align-middle mx-0.5">
          <Emoji unified={unified} emojiStyle={EmojiStyle.APPLE} size={emojiSize} lazyLoad />
        </span>
      );
    }
    return <React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>;
  });
}

function isImageAttachment(msg: TeamChatMessage): boolean {
  if (!msg.hasAttachment) return false;
  if (msg.attachmentContentType?.toLowerCase().startsWith("image/")) return true;
  const name = (msg.attachmentFileName || "").toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp)$/.test(name);
}

function parseQuotedMessage(raw: string): { quoteSender: string; quoteText: string; body: string } | null {
  const m = raw.match(/^>\s*\[Reply to ([^\]]+)\]:\s*(.+?)(?:\r?\n([\s\S]*))?$/);
  if (!m) return null;
  return { quoteSender: m[1].trim(), quoteText: m[2].trim(), body: (m[3] || "").trim() };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isSameDay) return "Today";
  return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
}

export function TeamChatPanel({
  teamId,
  teamCode,
  guideName,
}: {
  teamId: string;
  teamCode?: string;
  guideName?: string | null;
}) {
  const queryClient = useQueryClient();
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filesDrawerOpen, setFilesDrawerOpen] = useState(false);
  const [filesFilter, setFilesFilter] = useState<"all" | "images" | "docs">("all");
  const [replyingTo, setReplyingTo] = useState<TeamChatMessage | null>(null);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{ url: string; fileName: string; msg: TeamChatMessage } | null>(null);
  const [unreadCountByKey, setUnreadCountByKey] = useState<Record<string, number>>({});
  const [seenAtByKey, setSeenAtByKey] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(`collabex-chat-seen:${teamId}`);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  const markConversationSeen = (key: string, ts?: string) => {
    const seenIso = ts || new Date().toISOString();
    setUnreadCountByKey((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setSeenAtByKey((prev) => {
      const next = { ...prev, [key]: seenIso };
      try {
        window.localStorage.setItem(`collabex-chat-seen:${teamId}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    if (typeof window !== "undefined") {
      queueMicrotask(() => {
        window.dispatchEvent(new Event("collabex-chat-seen-updated"));
      });
    }
  };

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const emojiBoxRef = useRef<HTMLDivElement | null>(null);
  const plusBoxRef = useRef<HTMLDivElement | null>(null);

  const participantsQuery = useQuery({
    queryKey: ["team-chat-participants", teamId],
    queryFn: () => apiClient.get<TeamChatParticipant[]>(`/api/teams/${teamId}/chat/participants`),
    enabled: Boolean(teamId && guideName),
    retry: 1,
  });

  const participants = participantsQuery.data || [];
  const selectedRecipient = participants.find((p) => p.userId === selectedRecipientId) ?? null;

  const activityQuery = useQuery({
    queryKey: ["team-chat-activity", teamId],
    queryFn: () =>
      apiClient.get<{
        groupLastSentAtUtc: string | null;
        directLastSentAtBySender: Record<string, string>;
      }>(`/api/teams/${teamId}/chat/activity`),
    enabled: Boolean(teamId && guideName),
    retry: 1,
    refetchInterval: 10000,
  });

  const chatQuery = useQuery({
    queryKey: ["team-chat", teamId, selectedRecipientId],
    queryFn: () => {
      const qs = selectedRecipientId ? `?recipientUserId=${encodeURIComponent(selectedRecipientId)}` : "";
      return apiClient.get<TeamChatMessage[]>(`/api/teams/${teamId}/chat${qs}`);
    },
    enabled: Boolean(teamId && guideName),
    retry: 1,
    refetchInterval: 8000,
  });

  // Mark currently open conversation as seen whenever switched or new messages load
  useEffect(() => {
    if (!teamId || !guideName) return;
    const activeKey = selectedRecipientId ?? "GROUP";
    const msgs = chatQuery.data;
    const latestTs = msgs && msgs.length > 0 ? msgs[msgs.length - 1].sentAtUtc : new Date().toISOString();
    markConversationSeen(activeKey, latestTs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId, guideName, selectedRecipientId, chatQuery.data?.length]);

  useTeamFormationRealtime(
    (evt) => {
      if (evt.eventType === "TeamChatMessage" && evt.teamId === teamId) {
        void queryClient.refetchQueries({ queryKey: ["team-chat", teamId, selectedRecipientId], type: "active" });
        void queryClient.invalidateQueries({ queryKey: ["team-chat-activity", teamId] });

        if (evt.status === "DM" && evt.requestId) {
          if (selectedRecipientId === evt.requestId) {
            markConversationSeen(evt.requestId, evt.occurredAtUtc);
          } else {
            setUnreadCountByKey((prev) => ({
              ...prev,
              [evt.requestId!]: (prev[evt.requestId!] || 0) + 1,
            }));
          }
        } else if (evt.status === "GROUP") {
          if (selectedRecipientId === null) {
            markConversationSeen("GROUP", evt.occurredAtUtc);
          } else {
            setUnreadCountByKey((prev) => ({
              ...prev,
              GROUP: (prev.GROUP || 0) + 1,
            }));
          }
        }
      }
    },
    undefined,
    Boolean(teamId && guideName)
  );

  const parseUtcMs = (iso?: string | null): number => {
    if (!iso) return 0;
    const normalized = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
    const ms = new Date(normalized).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  };

  const isConversationUnread = (key: string, lastSentAtUtc?: string | null): boolean => {
    if ((unreadCountByKey[key] ?? 0) > 0) return true;
    if (!lastSentAtUtc) return false;
    const seenIso = seenAtByKey[key];
    if (!seenIso) return true;
    return parseUtcMs(lastSentAtUtc) > parseUtcMs(seenIso);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatQuery.data?.length]);

  useEffect(() => {
    if (!emojiOpen && !plusOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (emojiBoxRef.current && !emojiBoxRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
      if (plusBoxRef.current && !plusBoxRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEmojiOpen(false);
        setPlusOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [emojiOpen, plusOpen]);

  const messages = chatQuery.data || [];
  const pinnedMessages = useMemo(() => messages.filter((m) => m.isPinned), [messages]);
  const sharedFiles = useMemo(() => messages.filter((m) => m.hasAttachment), [messages]);
  const filteredSharedFiles = useMemo(() => {
    if (filesFilter === "images") return sharedFiles.filter(isImageAttachment);
    if (filesFilter === "docs") return sharedFiles.filter((m) => !isImageAttachment(m));
    return sharedFiles;
  }, [sharedFiles, filesFilter]);

  const displayedMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.message.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.attachmentFileName || "").toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  // Lazy-fetch authenticated image attachment previews
  useEffect(() => {
    const imgMsgs = messages.filter((m) => isImageAttachment(m) && !imagePreviewUrls[m.id]);
    if (imgMsgs.length === 0) return;
    let cancelled = false;
    for (const msg of imgMsgs) {
      void apiClient
        .getBlob(`/api/teams/${teamId}/chat/${msg.id}/attachment`)
        .then((blob) => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          setImagePreviewUrls((prev) => (prev[msg.id] ? prev : { ...prev, [msg.id]: url }));
        })
        .catch(() => {
          // ignore preview errors; download button remains available
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, teamId]);

  const groupedMessages = useMemo(() => {
    const groups: { day: string; items: TeamChatMessage[] }[] = [];
    for (const msg of displayedMessages) {
      const day = formatDayLabel(msg.sentAtUtc);
      const last = groups[groups.length - 1];
      if (!last || last.day !== day) {
        groups.push({ day, items: [msg] });
      } else {
        last.items.push(msg);
      }
    }
    return groups;
  }, [displayedMessages]);

  const sendText = async (textToSend: string) => {
    let text = textToSend.trim();
    if ((!text && !selectedFile) || sending) return;

    if (replyingTo) {
      const snippet = (replyingTo.message || replyingTo.attachmentFileName || "Attachment")
        .replace(/\r?\n/g, " ")
        .slice(0, 90);
      const quoted = `> [Reply to ${replyingTo.senderName}]: ${snippet}`;
      text = text ? `${quoted}\n${text}` : quoted;
    }

    setSending(true);
    try {
      let created: TeamChatMessage;
      if (selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        if (text) fd.append("message", text);
        if (selectedRecipientId) fd.append("recipientUserId", selectedRecipientId);
        created = await apiClient.postFormData<TeamChatMessage>(`/api/teams/${teamId}/chat/upload`, fd);
        setSelectedFile(null);
      } else {
        created = await apiClient.post<TeamChatMessage>(`/api/teams/${teamId}/chat`, {
          message: text,
          recipientUserId: selectedRecipientId,
        });
      }
      setDraft("");
      setReplyingTo(null);
      setEmojiOpen(false);
      setPlusOpen(false);
      queryClient.setQueryData<TeamChatMessage[]>(["team-chat", teamId, selectedRecipientId], (old = []) =>
        old.some((m) => m.id === created.id) ? old : [...old, created]
      );
      markConversationSeen(selectedRecipientId ?? "GROUP", created.sentAtUtc);
      inputRef.current?.focus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send message.", "error");
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendText(draft);
  };

  const handleTogglePin = async (messageId: string) => {
    try {
      await apiClient.post(`/api/teams/${teamId}/chat/${messageId}/pin`, {});
      await queryClient.invalidateQueries({ queryKey: ["team-chat", teamId] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not pin message.", "error");
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await apiClient.delete(`/api/teams/${teamId}/chat/${messageId}`);
      await queryClient.invalidateQueries({ queryKey: ["team-chat", teamId] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete message.", "error");
    }
  };

  const handleDownloadAttachment = async (msg: TeamChatMessage) => {
    try {
      const blob = await apiClient.getBlob(`/api/teams/${teamId}/chat/${msg.id}/attachment`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = msg.attachmentFileName || "attachment";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Download failed.", "error");
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
  };

  if (!guideName) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F1F5F9]/80 p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">
          Private Team Chat Locked
        </h3>
        <p className="mt-1 text-xs text-[#64748B]">
          Private chat unlocks once a Faculty Guide is assigned to this team.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Desktop Conversations Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-emerald-100/90 bg-gradient-to-b from-slate-50 via-[#F8FAFC] to-emerald-50/40 md:flex lg:w-72">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/60 backdrop-blur-xs px-4 py-3.5">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#047857]" />
            <span className="text-xs font-semibold tracking-tight text-[#0F172A]">
              Conversations
            </span>
          </div>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200/80">
            {participants.length + 1}
          </span>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3">
          {/* Team Group Room */}
          <div>
            <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Team Room
            </p>
            <button
              type="button"
              onClick={() => setSelectedRecipientId(null)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                selectedRecipientId === null
                  ? "bg-emerald-50/95 text-[#047857] ring-1 ring-emerald-200/90 shadow-2xs"
                  : "text-slate-700 hover:bg-white/90"
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  selectedRecipientId === null
                    ? "bg-[#047857] text-white"
                    : "bg-emerald-100/80 text-[#047857]"
                }`}
              >
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">Team &amp; Guide</p>
                <p className="truncate text-[10px] text-slate-500">
                  Everyone &amp; {guideName}
                </p>
              </div>
              {selectedRecipientId === null ? (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#047857]" />
              ) : isConversationUnread("GROUP", activityQuery.data?.groupLastSentAtUtc) ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#047857] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCountByKey.GROUP ? unreadCountByKey.GROUP : "New"}
                </span>
              ) : null}
            </button>
          </div>

          {/* 1-on-1 Direct Messages */}
          {participants.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Direct Messages
                </p>
                <span className="text-[10px] font-medium text-slate-400">
                  {participants.length}
                </span>
              </div>
              <div className="space-y-1">
                {participants.map((p) => {
                  const active = selectedRecipientId === p.userId;
                  return (
                    <button
                      key={p.userId}
                      type="button"
                      onClick={() => setSelectedRecipientId(p.userId)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                        active
                          ? "bg-emerald-50/95 text-[#047857] ring-1 ring-emerald-200/90 shadow-2xs"
                          : "text-slate-700 hover:bg-white/90"
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold overflow-hidden ${
                          active ? "bg-[#047857] text-white" : getAvatarTone(p.roleLabel)
                        }`}
                      >
                        {p.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatarUrl} alt={p.fullName} className="h-full w-full object-cover" />
                        ) : (
                          getInitials(p.fullName)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{p.fullName}</p>
                        <span
                          className={`mt-0.5 inline-block rounded-md border px-1.5 py-0 text-[9px] font-semibold ${
                            active
                              ? "border-emerald-200 bg-white/80 text-[#047857]"
                              : getRolePillTone(p.roleLabel)
                          }`}
                        >
                          {getShortRoleLabel(p.roleLabel)}
                        </span>
                      </div>
                      {active ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#047857]" />
                      ) : isConversationUnread(
                          p.userId,
                          activityQuery.data?.directLastSentAtBySender?.[p.userId]
                        ) ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#047857] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {unreadCountByKey[p.userId] ? unreadCountByKey[p.userId] : "New"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Conversation Pane */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 bg-gradient-to-r from-white via-emerald-50/30 to-teal-50/35 px-5 py-3">
          <div className="flex items-center gap-3">
            {selectedRecipient ? (
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold overflow-hidden ${getAvatarTone(
                  selectedRecipient.roleLabel
                )}`}
              >
                {selectedRecipient.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedRecipient.avatarUrl}
                    alt={selectedRecipient.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(selectedRecipient.fullName)
                )}
              </div>
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <Users className="h-4.5 w-4.5" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {selectedRecipient ? selectedRecipient.fullName : "Team & Guide Chat"}
                </h3>
                {selectedRecipient && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getRolePillTone(
                      selectedRecipient.roleLabel
                    )}`}
                  >
                    {getShortRoleLabel(selectedRecipient.roleLabel)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                {selectedRecipient ? (
                  <>
                    <Lock className="h-3 w-3 text-[#047857]" />
                    <span>Private 1-on-1 conversation</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="h-3.5 w-3.5 text-[#047857]" />
                    <span>
                      Guide: <strong className="text-[#0F172A]">{guideName}</strong>
                      {participants.length > 0 && ` • ${participants.length} participants`}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Search messages"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery("");
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                searchOpen
                  ? "border-emerald-300 bg-emerald-50 text-[#047857]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-[#047857]"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Shared files"
              onClick={() => setFilesDrawerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-[#047857]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Files</span>
              {sharedFiles.length > 0 && (
                <span className="rounded-full bg-emerald-100 px-1.5 py-0 text-[10px] font-bold text-[#047857]">
                  {sharedFiles.length}
                </span>
              )}
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-[#047857]">
              <Lock className="h-3 w-3" />
              <span className="hidden sm:inline">{selectedRecipient ? "Direct • Private" : "Team Private"}</span>
            </div>
          </div>
        </div>

        {/* Inline Message Search Bar */}
        {searchOpen && (
          <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages, names, or filenames..."
              className="flex-1 bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400"
            />
            {searchQuery.trim() && (
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                {displayedMessages.length} match{displayedMessages.length === 1 ? "" : "es"}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchOpen(false);
              }}
              className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Mobile Conversation Switcher */}
        {participants.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-4 py-2 md:hidden">
            <button
              type="button"
              onClick={() => setSelectedRecipientId(null)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition outline-none ${
                selectedRecipientId === null
                  ? "bg-[#047857] text-white shadow-2xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
              }`}
            >
              <Users className="h-3 w-3" />
              All
            </button>
            {participants.map((p) => {
              const active = selectedRecipientId === p.userId;
              return (
                <button
                  key={p.userId}
                  type="button"
                  onClick={() => setSelectedRecipientId(p.userId)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition outline-none ${
                    active
                      ? "bg-[#047857] text-white shadow-2xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                  }`}
                >
                  <span>{p.fullName}</span>
                  <span className={`text-[10px] ${active ? "text-emerald-100" : "text-slate-400"}`}>
                    {getShortRoleLabel(p.roleLabel)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

      {/* Pinned Messages Banner */}
      {pinnedMessages.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-200/80 bg-amber-50/80 px-5 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-amber-900">
            <Pin className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span className="shrink-0 font-semibold">Pinned:</span>
            <span className="truncate text-amber-800">
              {pinnedMessages[pinnedMessages.length - 1].message ||
                pinnedMessages[pinnedMessages.length - 1].attachmentFileName}
            </span>
            {pinnedMessages.length > 1 && (
              <span className="shrink-0 rounded-full bg-amber-200/70 px-1.5 py-0.2 text-[10px] font-semibold text-amber-900">
                +{pinnedMessages.length - 1}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleTogglePin(pinnedMessages[pinnedMessages.length - 1].id)}
            className="shrink-0 text-[11px] font-semibold text-amber-800 hover:underline"
          >
            Unpin
          </button>
        </div>
      )}

      {/* Messages Canvas */}
      <div
        className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
        style={{
          backgroundColor: "#F6F9F8",
          backgroundImage:
            "radial-gradient(rgba(16, 185, 129, 0.14) 0.75px, transparent 0.75px), linear-gradient(135deg, rgba(241, 245, 249, 0.85) 0%, rgba(236, 253, 245, 0.45) 100%)",
          backgroundSize: "18px 18px, 100% 100%",
        }}
      >
        {chatQuery.isLoading ? (
          <div className="flex h-full items-center justify-center">
            <p className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-slate-500 shadow-2xs">
              Loading conversation...
            </p>
          </div>
        ) : chatQuery.isError ? (
          <div className="flex h-full items-center justify-center">
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
              Could not load team chat right now.
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            {selectedRecipient ? (
              <>
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-bold shadow-sm overflow-hidden ${getAvatarTone(
                    selectedRecipient.roleLabel
                  )}`}
                >
                  {selectedRecipient.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedRecipient.avatarUrl}
                      alt={selectedRecipient.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(selectedRecipient.fullName)
                  )}
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  Start a private chat with {selectedRecipient.fullName}
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#64748B]">
                  Messages here are strictly private between you and {selectedRecipient.fullName}.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {[
                    `Hi ${selectedRecipient.fullName.split(" ")[0]}, quick question 👋`,
                    "Could you review this update when free? 📄",
                    "Let's sync on our next milestone ✅",
                  ].map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendText(starter)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-[#047857]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-[#047857] shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  Start your team&apos;s private conversation
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#64748B]">
                  Discuss progress, share documents, or ask {guideName} for feedback — only your team and guide can see this.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendText(starter)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-[#047857]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          groupedMessages.map((group) => (
            <div key={group.day} className="space-y-2.5">
              <div className="sticky top-0 z-10 flex justify-center py-1">
                <span className="rounded-full border border-slate-200/90 bg-white/95 px-3 py-0.5 text-[10px] font-semibold text-slate-500 shadow-2xs backdrop-blur-xs">
                  {group.day}
                </span>
              </div>

              {group.items.map((msg, index) => {
                const prev = index > 0 ? group.items[index - 1] : null;
                const isSameSenderAsPrev = Boolean(prev && prev.senderUserId === msg.senderUserId);
                const isGuide = msg.senderRoleLabel === "Faculty Guide";
                const timeStr = new Date(msg.sentAtUtc).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });

                const parsedQuote = msg.message ? parseQuotedMessage(msg.message) : null;
                const displayBody = parsedQuote ? parsedQuote.body : msg.message;
                const isImg = isImageAttachment(msg);
                const previewUrl = imagePreviewUrls[msg.id];

                const actionButtons = (
                  <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      title="Reply"
                      onClick={() => {
                        setReplyingTo(msg);
                        inputRef.current?.focus();
                      }}
                      className="rounded-lg bg-white/90 p-1 text-slate-500 shadow-2xs ring-1 ring-slate-200/80 hover:text-[#047857]"
                    >
                      <Reply className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={msg.isPinned ? "Unpin message" : "Pin message"}
                      onClick={() => void handleTogglePin(msg.id)}
                      className="rounded-lg bg-white/90 p-1 text-slate-500 shadow-2xs ring-1 ring-slate-200/80 hover:text-amber-600"
                    >
                      {msg.isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                    </button>
                    {msg.isMine && (
                      <button
                        type="button"
                        title="Delete message"
                        onClick={() => void handleDeleteMessage(msg.id)}
                        className="rounded-lg bg-white/90 p-1 text-slate-500 shadow-2xs ring-1 ring-slate-200/80 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );

                const quoteBlock = parsedQuote && (
                  <div
                    className={`mb-1.5 rounded-lg border-l-2 px-2.5 py-1.5 text-[11px] ${
                      msg.isMine
                        ? "border-emerald-200 bg-white/15 text-emerald-50"
                        : "border-[#047857] bg-emerald-50/80 text-slate-700"
                    }`}
                  >
                    <div className={`font-semibold text-[10px] ${msg.isMine ? "text-emerald-100" : "text-[#047857]"}`}>
                      {parsedQuote.quoteSender}
                    </div>
                    <div className="line-clamp-2 opacity-90">{parsedQuote.quoteText}</div>
                  </div>
                );

                const attachmentBlock = msg.hasAttachment && (
                  isImg && previewUrl ? (
                    <div className="mt-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            url: previewUrl,
                            fileName: msg.attachmentFileName || "Image",
                            msg,
                          })
                        }
                        className="block overflow-hidden rounded-xl border border-white/20"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewUrl}
                          alt={msg.attachmentFileName || "Shared image"}
                          className="max-h-56 w-auto rounded-xl object-cover transition hover:opacity-95"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadAttachment(msg)}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium hover:underline ${
                          msg.isMine ? "text-emerald-100" : "text-[#047857]"
                        }`}
                      >
                        <Download className="h-3 w-3" /> {msg.attachmentFileName || "Download"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDownloadAttachment(msg)}
                      className={`mt-1.5 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[11px] transition ${
                        msg.isMine
                          ? "bg-white/15 text-white hover:bg-white/25"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {isImg ? <ImageIcon className="h-3.5 w-3.5 shrink-0" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
                        <span className="truncate font-medium">
                          {msg.attachmentFileName || "Attachment"}
                        </span>
                      </span>
                      <Download className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )
                );

                if (msg.isMine) {
                  return (
                    <div
                      key={msg.id}
                      className={`group flex items-center justify-end gap-2 ${isSameSenderAsPrev ? "mt-0.5" : "mt-2"}`}
                    >
                      {actionButtons}
                      <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-gradient-to-br from-[#059669] via-[#047857] to-[#0D9488] px-4 py-2.5 text-xs leading-relaxed text-white shadow-md shadow-emerald-900/15">
                        {msg.isPinned && (
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-amber-200">
                            <Pin className="h-2.5 w-2.5" /> Pinned
                          </div>
                        )}
                        {quoteBlock}
                        {displayBody && (
                          <p className="whitespace-pre-wrap leading-relaxed">
                            {renderMessageWithAppleEmojis(displayBody)}
                          </p>
                        )}
                        {attachmentBlock}
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-100/85">
                          <span>{timeStr}</span>
                          <CheckCheck className="h-3 w-3 text-emerald-200" />
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`group flex items-start gap-2.5 ${isSameSenderAsPrev ? "mt-0.5" : "mt-2"}`}
                  >
                    {isSameSenderAsPrev ? (
                      <div className="w-7 shrink-0" />
                    ) : (
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold shadow-2xs overflow-hidden ${
                          isGuide
                            ? "bg-emerald-100 text-[#047857] ring-1 ring-emerald-300"
                            : "bg-white text-slate-700 ring-1 ring-slate-200"
                        }`}
                      >
                        {msg.senderAvatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={msg.senderAvatarUrl}
                            alt={msg.senderName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(msg.senderName)
                        )}
                      </div>
                    )}
                    <div className="max-w-[75%]">
                      {!isSameSenderAsPrev && (
                        <div className="mb-1 flex items-center gap-1.5 text-[11px]">
                          <span className="font-semibold text-[#0F172A]">{msg.senderName}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.2 text-[10px] font-semibold ${
                              isGuide
                                ? "bg-emerald-100 text-[#047857]"
                                : "bg-slate-200/80 text-slate-700"
                            }`}
                          >
                            {msg.senderRoleLabel}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <div
                          className={`rounded-2xl rounded-tl-sm px-4 py-2.5 text-xs leading-relaxed shadow-sm ${
                            isGuide
                              ? "border border-emerald-200 bg-emerald-50/95 text-[#0F172A]"
                              : "border border-slate-200/90 bg-white text-[#0F172A]"
                          }`}
                        >
                          {msg.isPinned && (
                            <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-amber-600">
                              <Pin className="h-2.5 w-2.5" /> Pinned
                            </div>
                          )}
                          {quoteBlock}
                        {displayBody && (
                          <p className="whitespace-pre-wrap leading-relaxed">
                            {renderMessageWithAppleEmojis(displayBody)}
                          </p>
                        )}
                          {attachmentBlock}
                          <div className="mt-1 text-right text-[10px] text-slate-400">
                            {timeStr}
                          </div>
                        </div>
                        {actionButtons}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Replying-To Preview Bar */}
      {replyingTo && (
        <div className="flex items-center justify-between gap-2 border-t border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 border-l-2 border-[#047857] pl-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#047857]">
                Replying to {replyingTo.senderName}
              </p>
              <p className="truncate text-[11px] text-slate-700">
                {replyingTo.message || replyingTo.attachmentFileName || "Attachment"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="rounded p-0.5 text-slate-500 hover:bg-white hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selected Attachment Preview */}
      {selectedFile && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-emerald-50/60 px-4 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-[#047857]">
            <Paperclip className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-medium">{selectedFile.name}</span>
            <span className="shrink-0 text-[11px] text-slate-500">
              ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedFile(null)}
            className="rounded p-0.5 text-slate-500 hover:bg-white hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Composer Bar matching mockup (+, Attach, Emoji, Pill Input, Send) */}
      <form
        onSubmit={handleSend}
        className="relative flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3"
      >
        {/* + Quick Actions */}
        <div ref={plusBoxRef} className="relative">
          <button
            type="button"
            aria-label="Quick actions"
            onClick={() => {
              setPlusOpen((v) => !v);
              setEmojiOpen(false);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-[#047857] transition hover:bg-emerald-100"
          >
            <Plus className="h-4 w-4" />
          </button>
          {plusOpen && (
            <div className="absolute bottom-12 left-0 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Templates
              </p>
              {PLUS_ACTIONS.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => {
                    setDraft(act.text);
                    setPlusOpen(false);
                    inputRef.current?.focus();
                  }}
                  className="block w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-[#047857]"
                >
                  {act.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPlusOpen(false);
                  fileInputRef.current?.click();
                }}
                className="block w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-[#047857]"
              >
                Attach File / Image
              </button>
            </div>
          )}
        </div>

        {/* Attach File */}
        <button
          type="button"
          aria-label="Attach file"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt,.zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setSelectedFile(f);
            e.target.value = "";
          }}
        />

        {/* Emoji Picker */}
        <div ref={emojiBoxRef} className="relative">
          <button
            type="button"
            aria-label="Insert emoji"
            onClick={() => {
              setEmojiOpen((v) => !v);
              setPlusOpen(false);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              emojiOpen
                ? "bg-emerald-50 text-[#047857]"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            }`}
          >
            <Smile className="h-4 w-4" />
          </button>

          {emojiOpen && (
            <div className="absolute bottom-12 left-0 z-30 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <EmojiPicker
                onEmojiClick={(emojiData: EmojiClickData) => handleInsertEmoji(emojiData.emoji)}
                emojiStyle={EmojiStyle.APPLE}
                theme={Theme.LIGHT}
                searchPlaceholder="Search emojis..."
                width={320}
                height={380}
                lazyLoadEmojis
                previewConfig={{ showPreview: false }}
              />
            </div>
          )}
        </div>

        {/* Pill Input */}
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={2000}
          placeholder={
            selectedRecipient
              ? `Write a private message to ${selectedRecipient.fullName}...`
              : "Write a message to your team & guide..."
          }
          className="flex-1 rounded-full border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-xs text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#047857] focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
        />

        {/* Pill Send Button */}
        <button
          type="submit"
          disabled={sending || (!draft.trim() && !selectedFile)}
          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#059669] to-[#047857] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-[#047857] hover:to-[#065F46] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Send</span>
        </button>
      </form>
      </div>

      {/* Shared Files Drawer */}
      {filesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs"
          onClick={() => setFilesDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Shared Files</h3>
                <p className="text-[11px] text-slate-500">
                  {sharedFiles.length} file{sharedFiles.length === 1 ? "" : "s"} in this conversation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilesDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-2.5 text-xs">
              {(["all", "images", "docs"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilesFilter(f)}
                  className={`rounded-full px-3 py-1 font-semibold capitalize transition ${
                    filesFilter === f
                      ? "bg-[#047857] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {filteredSharedFiles.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-500">
                  No shared files yet.
                </div>
              ) : (
                filteredSharedFiles.map((fileMsg) => {
                  const isImg = isImageAttachment(fileMsg);
                  const preview = imagePreviewUrls[fileMsg.id];
                  return (
                    <div
                      key={fileMsg.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isImg && preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={preview}
                            alt={fileMsg.attachmentFileName || "Image"}
                            onClick={() =>
                              setLightboxImage({
                                url: preview,
                                fileName: fileMsg.attachmentFileName || "Image",
                                msg: fileMsg,
                              })
                            }
                            className="h-10 w-10 shrink-0 cursor-pointer rounded-lg object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#047857]">
                            {isImg ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {fileMsg.attachmentFileName || "Attachment"}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {fileMsg.senderName} • {formatDayLabel(fileMsg.sentAtUtc)}
                            {fileMsg.attachmentSizeBytes
                              ? ` • ${Math.max(1, Math.round(fileMsg.attachmentSizeBytes / 1024))} KB`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadAttachment(fileMsg)}
                        className="shrink-0 rounded-lg border border-emerald-200 bg-white p-1.5 text-[#047857] hover:bg-emerald-50"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-4 text-xs text-white">
              <span className="truncate font-semibold">{lightboxImage.fileName}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadAttachment(lightboxImage.msg)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 font-semibold hover:bg-white/25"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.url}
              alt={lightboxImage.fileName}
              className="max-h-[80vh] w-auto mx-auto rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
