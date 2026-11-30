"use client";

import React, { useState, useTransition } from "react";
import {
  Search,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { getAdminAuditLogs } from "@/actions/admin";

interface AuditLogEntry {
  id: string;
  action: string;
  resource: string;
  resourceId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  institutionId: string;
  details: Record<string, unknown>;
  timestamp: string;
}

interface AdminAuditViewProps {
  initialLogs: AuditLogEntry[];
  initialTotalCount: number;
  initialTotalPages: number;
  actions: string[];
  institutions: Array<{ code: string; name: string }>;
}

export function AdminAuditView({
  initialLogs,
  initialTotalCount,
  initialTotalPages,
  actions,
  institutions,
}: AdminAuditViewProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>(initialLogs);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [instFilter, setInstFilter] = useState("all");
  const [isPending, startTransition] = useTransition();

  const fetchLogs = (nextPage = 1, nextSearch = search, nextAction = actionFilter, nextInst = instFilter) => {
    startTransition(async () => {
      const res = await getAdminAuditLogs({
        search: nextSearch,
        action: nextAction,
        institutionId: nextInst,
        page: nextPage,
        limit: 30,
      });
      if (res.success) {
        setLogs(res.logs);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
        setPage(res.page);
      }
    });
  };

  const handleExportCsv = () => {
    const header = ["Timestamp", "Action", "Actor", "Actor Role", "Institution", "Resource", "Resource ID"];
    const rows = logs.map((l) => [
      l.timestamp,
      l.action,
      l.actorName,
      l.actorRole,
      l.institutionId,
      l.resource,
      l.resourceId,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alma-audit-logs-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep">
            System <em>Audit Logs</em>
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Immutable compliance &amp; governance history across all institutions ({totalCount} entries).
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={logs.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-deep text-sm font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Download className="w-4 h-4 text-primary-600" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchLogs(1)}
            placeholder="Search action, resource, or ID..."
            className="w-full pl-10 pr-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            fetchLogs(1, search, e.target.value, instFilter);
          }}
          className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Actions</option>
          {actions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>

        <select
          value={instFilter}
          onChange={(e) => {
            setInstFilter(e.target.value);
            fetchLogs(1, search, actionFilter, e.target.value);
          }}
          className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Institutions</option>
          {institutions.map((i) => (
            <option key={i.code} value={i.code}>
              {i.code} · {i.name}
            </option>
          ))}
        </select>

        <button
          onClick={() => fetchLogs(1)}
          disabled={isPending}
          className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Apply Filters</span>
        </button>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-stone-200/80 bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <th className="py-3.5 px-4">Timestamp</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Actor</th>
                <th className="py-3.5 px-4">Institution</th>
                <th className="py-3.5 px-4">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-500">
                    No audit records match your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50/60 transition-colors">
                    <td className="py-3.5 px-4 text-xs text-stone-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary-50 text-primary-700 text-xs font-semibold">
                        <FileText className="w-3.5 h-3.5" />
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-deep text-xs">{log.actorName}</p>
                      <p className="text-[11px] text-stone-500">{log.actorRole}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-xs font-semibold">
                        {log.institutionId}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-stone-600">
                      <span className="font-semibold text-deep">{log.resource}</span>
                      {log.resourceId && <span className="text-stone-400"> · {log.resourceId}</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-600">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} entries)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1 || isPending}
              onClick={() => fetchLogs(page - 1)}
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={page >= totalPages || isPending}
              onClick={() => fetchLogs(page + 1)}
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
