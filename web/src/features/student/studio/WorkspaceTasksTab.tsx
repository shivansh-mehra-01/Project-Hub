"use client";

import React, { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  flexRender,
  createColumnHelper,
} from "@tanstack/react-table";
import {
  LayoutGrid,
  Table as TableIcon,
  Plus,
  Search,
  Trash2,
  Edit3,
  CheckSquare,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Layers,
  User,
  Calendar,
} from "lucide-react";
import type { SprintTaskDto, SprintTaskStatus, TeamMemberDto } from "@/lib/api/types";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioEmptyState,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

const TASK_STATUSES: SprintTaskStatus[] = ["Todo", "InProgress", "InReview", "Done", "Blocked"];

const COLUMN_META: Record<
  SprintTaskStatus,
  {
    label: string;
    dotClass: string;
    titleClass: string;
    countClass: string;
    barClass: string;
    selectClass: string;
    emptyDesc: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  Todo: {
    label: "Todo",
    dotClass: "text-blue-600",
    titleClass: "text-slate-800",
    countClass: "bg-slate-200/70 text-slate-700",
    barClass: "bg-blue-500",
    selectClass: "border-blue-200/80 bg-blue-50/70 text-blue-700",
    emptyDesc: "No tasks queued yet.",
    Icon: CheckSquare,
  },
  InProgress: {
    label: "In Progress",
    dotClass: "text-amber-600",
    titleClass: "text-slate-800",
    countClass: "bg-amber-100 text-amber-800",
    barClass: "bg-amber-500",
    selectClass: "border-amber-200/80 bg-amber-50/70 text-amber-800",
    emptyDesc: "Active tasks appear here.",
    Icon: RefreshCw,
  },
  InReview: {
    label: "In Review",
    dotClass: "text-violet-600",
    titleClass: "text-slate-800",
    countClass: "bg-violet-100 text-violet-800",
    barClass: "bg-violet-500",
    selectClass: "border-violet-200/80 bg-violet-50/70 text-violet-700",
    emptyDesc: "Tasks awaiting review.",
    Icon: ShieldCheck,
  },
  Done: {
    label: "Done",
    dotClass: "text-emerald-600",
    titleClass: "text-slate-800",
    countClass: "bg-emerald-100 text-emerald-800",
    barClass: "bg-emerald-600",
    selectClass: "border-emerald-200/80 bg-emerald-50/70 text-emerald-700",
    emptyDesc: "Completed tasks appear here.",
    Icon: CheckCircle2,
  },
  Blocked: {
    label: "Blocked",
    dotClass: "text-rose-600",
    titleClass: "text-slate-800",
    countClass: "bg-rose-100 text-rose-800",
    barClass: "bg-rose-500",
    selectClass: "border-rose-200/80 bg-rose-50/70 text-rose-700",
    emptyDesc: "No blocked items.",
    Icon: AlertCircle,
  },
};

export function WorkspaceTasksTab({
  tasks,
  members,
  isTeamLead = false,
  onRefresh,
  externalCreateOpen,
  onExternalCreateClose,
}: {
  tasks: SprintTaskDto[];
  members: TeamMemberDto[];
  isTeamLead?: boolean;
  onRefresh: () => void;
  externalCreateOpen?: boolean;
  onExternalCreateClose?: () => void;
}) {
  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<SprintTaskDto | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [categoryTag, setCategoryTag] = useState("Feature");
  const [assignedToUserId, setAssignedToUserId] = useState("");
  const [status, setStatus] = useState<SprintTaskStatus>("Todo");
  const [dueDateUtc, setDueDateUtc] = useState("");

  const isDrawerOpen = drawerOpen || Boolean(externalCreateOpen);

  const openCreate = () => {
    setEditingTask(null);
    setTitle("");
    setCategoryTag("Feature");
    setAssignedToUserId("");
    setStatus("Todo");
    setDueDateUtc("");
    setDrawerOpen(true);
  };

  const openEdit = (task: SprintTaskDto) => {
    setEditingTask(task);
    setTitle(task.title);
    setCategoryTag(task.categoryTag || "Feature");
    setAssignedToUserId(task.assignedToUserId || "");
    setStatus(task.status);
    setDueDateUtc(task.dueDateUtc ? task.dueDateUtc.slice(0, 10) : "");
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingTask(null);
    onExternalCreateClose?.();
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesSearch =
        !search.trim() ||
        t.title.toLowerCase().includes(search.toLowerCase()) ||
        (t.categoryTag || "").toLowerCase().includes(search.toLowerCase()) ||
        (t.assigneeName || "").toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || t.status === statusFilter;
      const matchesAssignee =
        assigneeFilter === "ALL" ||
        (assigneeFilter === "UNASSIGNED"
          ? !t.assignedToUserId
          : t.assignedToUserId === assigneeFilter);
      return matchesSearch && matchesStatus && matchesAssignee;
    });
  }, [tasks, search, statusFilter, assigneeFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("Task title is required.", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        categoryTag: categoryTag.trim() || "General",
        assignedToUserId: assignedToUserId || undefined,
        status,
        dueDateUtc: dueDateUtc ? new Date(dueDateUtc).toISOString() : undefined,
      };
      if (editingTask) {
        await studentApi.updateWorkspaceTask(editingTask.id, payload);
        showToast("Task updated.", "success");
      } else {
        await studentApi.createWorkspaceTask(payload);
        showToast("Task created.", "success");
      }
      closeDrawer();
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save task.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, newStatus: SprintTaskStatus) => {
    try {
      await studentApi.updateTaskStatus(taskId, { status: newStatus });
      showToast(`Moved to ${newStatus}`, "success");
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update status.", "error");
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await studentApi.deleteWorkspaceTask(taskId);
      showToast("Task deleted.", "success");
      closeDrawer();
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete task.", "error");
    }
  };

  const columnHelper = createColumnHelper<SprintTaskDto>();
  const columns = useMemo(
    () => [
      columnHelper.accessor("title", {
        header: "Task",
        cell: (info) => (
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-100">{info.getValue()}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {info.row.original.categoryTag}
            </p>
          </div>
        ),
      }),
      columnHelper.accessor("assigneeName", {
        header: "Assignee",
        cell: (info) => (
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {info.getValue() || "Unassigned"}
          </span>
        ),
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (info) => (
          <select
            aria-label={`Status for ${info.row.original.title}`}
            value={info.getValue()}
            onChange={(e) =>
              handleStatusChange(info.row.original.id, e.target.value as SprintTaskStatus)
            }
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {TASK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        ),
      }),
      columnHelper.accessor("dueDateUtc", {
        header: "Due Date",
        cell: (info) => (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {formatShortDate(info.getValue())}
          </span>
        ),
      }),
      columnHelper.display({
        id: "actions",
        header: "",
        cell: (info) =>
          isTeamLead ? (
            <button
              type="button"
              onClick={() => openEdit(info.row.original)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Edit task"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          ) : null,
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const table = useReactTable({
    data: filteredTasks,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-56 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#047857] focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            {TASK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filter by assignee"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#047857] focus:outline-none"
          >
            <option value="ALL">All Members</option>
            <option value="UNASSIGNED">Unassigned</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                viewMode === "board"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-500"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                viewMode === "table"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-500"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" /> Table
            </button>
          </div>
          {isTeamLead && (
            <StudioButton size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> New Task
            </StudioButton>
          )}
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <StudioEmptyState
          title="No sprint tasks yet"
          description={
            isTeamLead
              ? "Break your project into trackable tasks and assign them to team members."
              : "Your Team Lead hasn't assigned any sprint tasks yet."
          }
          action={
            isTeamLead ? (
              <StudioButton size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Add First Task
              </StudioButton>
            ) : undefined
          }
        />
      ) : viewMode === "board" ? (
        <div className="grid gap-3.5 md:grid-cols-3 xl:grid-cols-5">
          {TASK_STATUSES.map((col) => {
            const meta = COLUMN_META[col];
            const ColIcon = meta.Icon;
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="flex min-h-[280px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#F1F5F9]"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2.5">
                  <div className={`flex items-center gap-2 text-xs font-semibold ${meta.titleClass}`}>
                    <ColIcon className={`h-3.5 w-3.5 ${meta.dotClass}`} />
                    <span>{meta.label}</span>
                  </div>
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${meta.countClass}`}
                  >
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/60 px-3 py-6 text-center">
                      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white shadow-2xs">
                        <ColIcon className={`h-4 w-4 ${meta.dotClass}`} />
                      </div>
                      <p className="text-xs font-medium text-slate-700">
                        No {meta.label} tasks
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {meta.emptyDesc}
                      </p>
                      {col === "Todo" && isTeamLead && (
                        <button
                          type="button"
                          onClick={openCreate}
                          className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:text-emerald-700"
                        >
                          <Plus className="h-3 w-3" /> Add Task
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {colTasks.map((t) => (
                        <div
                          key={t.id}
                          className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-3 pl-4 shadow-sm transition hover:border-slate-300 hover:shadow-md"
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 w-[3px] ${meta.barClass}`}
                          />
                          {isTeamLead ? (
                            <button
                              type="button"
                              onClick={() => openEdit(t)}
                              className="block w-full text-left text-[13px] font-semibold leading-snug text-slate-900 hover:text-emerald-700"
                            >
                              {t.title}
                            </button>
                          ) : (
                            <p className="block w-full text-left text-[13px] font-semibold leading-snug text-slate-900">
                              {t.title}
                            </p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100/80 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              <Layers className="h-3 w-3 text-slate-400" />
                              {t.categoryTag}
                            </span>
                            <span className="inline-flex items-center gap-1 truncate text-[11px] text-slate-600">
                              <User className="h-3 w-3 text-slate-400" />
                              {t.assigneeName || "Unassigned"}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                t.isOverdue && t.status !== "Done"
                                  ? "text-rose-600"
                                  : "text-slate-500"
                              }`}
                            >
                              <Calendar className="h-3 w-3" />
                              {formatShortDate(t.dueDateUtc)}
                            </span>
                            <select
                              aria-label={`Change status for ${t.title}`}
                              value={t.status}
                              onChange={(e) =>
                                handleStatusChange(t.id, e.target.value as SprintTaskStatus)
                              }
                              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-semibold outline-none ${meta.selectClass}`}
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {COLUMN_META[st].label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <StudioCard padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-3">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </StudioCard>
      )}

      {/* Create / Edit Task Slide-Over Drawer */}
      <StudioDrawer
        open={isDrawerOpen}
        onClose={closeDrawer}
        title={editingTask ? "Edit Sprint Task" : "Create Sprint Task"}
        subtitle="Keep sprint tasks focused and assigned to a team member."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Implement SignalR notification listener"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <input
                type="text"
                value={categoryTag}
                onChange={(e) => setCategoryTag(e.target.value)}
                placeholder="Feature, Backend, Docs..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SprintTaskStatus)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {TASK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Assignee
              </label>
              <select
                value={assignedToUserId}
                onChange={(e) => setAssignedToUserId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Due Date
              </label>
              <input
                type="date"
                value={dueDateUtc}
                onChange={(e) => setDueDateUtc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            {editingTask ? (
              <StudioButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleDelete(editingTask.id)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </StudioButton>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <StudioButton type="button" variant="secondary" onClick={closeDrawer}>
                Cancel
              </StudioButton>
              <StudioButton type="submit" loading={saving}>
                {editingTask ? "Save Changes" : "Create Task"}
              </StudioButton>
            </div>
          </div>
        </form>
      </StudioDrawer>
    </div>
  );
}
