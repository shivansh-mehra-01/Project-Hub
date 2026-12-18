import React from "react";
import { ActionQueueItemDto } from "@/lib/api/types";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { FileCheck, FileText, Calendar, ArrowRight } from "lucide-react";

export interface ActionQueueTableProps {
  items: ActionQueueItemDto[];
  isLoading?: boolean;
  onInspectLog: (item: ActionQueueItemDto) => void;
  onInspectProposal: (item: ActionQueueItemDto) => void;
}

export const ActionQueueTable: React.FC<ActionQueueTableProps> = ({
  items,
  isLoading,
  onInspectLog,
  onInspectProposal,
}) => {
  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-16 bg-slate-100 animate-pulse rounded-lg border border-slate-200"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<FileCheck className="w-5 h-5 text-emerald-600" />}
        title="Action Queue Clear"
        description="All weekly progress logbooks and student project proposals have been reviewed."
        className="border-0 bg-transparent rounded-none py-10"
      />
    );
  }

  return (
    <div className="w-full overflow-hidden">
      <table className="w-full table-fixed text-left text-xs">
        <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] uppercase font-semibold text-[11px] tracking-wider">
          <tr>
            <th className="py-2.5 px-4">Item &amp; Project</th>
            <th className="py-2.5 px-3 w-32 hidden sm:table-cell">Submitted</th>
            <th className="py-2.5 px-4 w-36 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0]">
          {items.map((item) => {
            const isLog = item.type === "LogVerification";
            return (
              <tr
                key={item.itemId}
                className="hover:bg-slate-50/80 transition-colors group"
              >
                <td className="py-3 px-4 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        isLog ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {isLog ? <Calendar className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                      {isLog ? "Weekly Log" : "Proposal"}
                    </span>
                    <Badge variant="neutral" className="font-mono text-[10px] px-1.5 py-0">
                      {item.teamCode || "TEAM"}
                    </Badge>
                  </div>
                  <p className="truncate font-semibold text-[#0F172A]" title={item.teamTitle}>
                    {item.teamTitle}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]" title={item.description}>
                    {item.description}
                  </p>
                </td>
                <td className="py-3 px-3 text-[11px] text-[#64748B] whitespace-nowrap hidden sm:table-cell">
                  {new Date(item.submittedAtUtc).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {isLog ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onInspectLog(item)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Verify Log
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onInspectProposal(item)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Review
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
