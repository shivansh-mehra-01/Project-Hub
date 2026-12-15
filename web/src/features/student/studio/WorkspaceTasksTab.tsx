"use client";

import React, { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  flexRender,
  createColumnHelper,
} from "@tanstack/react-table";
import { LayoutGrid, Table as TableIcon, Plus, Search, Trash2, Edit3 } from "lucide-react";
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

export function WorkspaceTasksTab({
  tasks,
  members,
  onRefresh,
  externalCreateOpen,
  onExternalCreateClose,
}: {
  tasks: SprintTaskDto[];
  members: TeamMemberDto[];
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
        cell: (info) => (
          <button
            type="button"
            onClick={() => openEdit(info.row.original)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Edit task"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
        ),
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
          <StudioButton size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> New Task
          </StudioButton>
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <StudioEmptyState
          title="No sprint tasks yet"
          description="Break your project into trackable tasks and assign them to team members."
          action={
            <StudioButton size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Add First Task
            </StudioButton>
          }
        />
      ) : viewMode === "board" ? (
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {TASK_STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="flex min-h-[220px] flex-col rounded-2xl border border-slate-200/80 bg-slate-100/60 p-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <StudioBadge tone={statusToTone(col)}>{col}</StudioBadge>
                  <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>
                {colTasks.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200/80 p-4 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
                    No {col} tasks
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {colTasks.map((t) => (
                    <StudioCard key={t.id} padding="p-3" className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="text-left text-xs font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-500"
                        >
                          {t.title}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{t.categoryTag}</span>
                        <span>{t.assigneeName || "Unassigned"}</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2">
                        <span
                          className={`text-[10px] font-medium ${
                            t.isOverdue && t.status !== "Done"
                              ? "text-[#DC2626]"
                              : "text-[#64748B]"
                          }`}
                        >
                          {formatShortDate(t.dueDateUtc)}
                          {t.isOverdue && t.status !== "Done" ? " (Overdue)" : ""}
                        </span>
                        <select
                          aria-label={`Change status for ${t.title}`}
                          value={t.status}
                          onChange={(e) =>
                            handleStatusChange(t.id, e.target.value as SprintTaskStatus)
                          }
                          className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {TASK_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </StudioCard>
                  ))}
                </div>
                )}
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
