"use client";

import React, { useState, useTransition } from "react";
import {
  Search,
  UserPlus,
  Shield,
  CheckCircle2,
  Ban,
  RotateCcw,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  getAdminUsers,
  createAdminProvisionedUser,
  updateAdminUser,
} from "@/actions/admin";
import type { UserRole } from "@/lib/models/User";

interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  institutionId: string;
  designation: string;
  isVerified: boolean;
  verificationStatus: string;
  twoFactorEnabled: boolean;
  isDeleted: boolean;
  createdAt: string;
}

interface AdminUsersViewProps {
  initialUsers: AdminUserItem[];
  initialTotalCount: number;
  initialTotalPages: number;
  institutions: Array<{ code: string; name: string }>;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: "student", label: "Student" },
  { value: "alumni", label: "Alumni" },
  { value: "alumni_mentor", label: "Alumni Mentor" },
  { value: "alumni_relations_officer", label: "Alumni Relations Officer" },
  { value: "placement_officer", label: "Placement Officer" },
  { value: "administrator", label: "Administrator" },
];

export function AdminUsersView({
  initialUsers,
  initialTotalCount,
  initialTotalPages,
  institutions,
}: AdminUsersViewProps) {
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [instFilter, setInstFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");

  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Provision Modal State
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [provName, setProvName] = useState("");
  const [provEmail, setProvEmail] = useState("");
  const [provPassword, setProvPassword] = useState("");
  const [provRole, setProvRole] = useState<"alumni_relations_officer" | "administrator" | "placement_officer">(
    "alumni_relations_officer"
  );
  const [provInst, setProvInst] = useState(institutions[0]?.code || "INST-001");
  const [provDesignation, setProvDesignation] = useState("");
  const [isProvisioning, setIsProvisioning] = useState(false);

  const fetchUsers = (nextPage = 1, nextSearch = search, nextRole = roleFilter, nextInst = instFilter, nextStatus = statusFilter) => {
    startTransition(async () => {
      const res = await getAdminUsers({
        search: nextSearch,
        role: nextRole,
        institutionId: nextInst,
        status: nextStatus,
        page: nextPage,
        limit: 20,
      });
      if (res.success) {
        setUsers(res.users);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
        setPage(res.page);
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    setFeedback(null);
    const res = await updateAdminUser({ userId, role: newRole });
    if (res.success) {
      setFeedback({ type: "success", text: res.message });
      fetchUsers(page);
    } else {
      setFeedback({ type: "error", text: res.error });
    }
  };

  const handleToggleSuspend = async (user: AdminUserItem) => {
    setFeedback(null);
    const res = await updateAdminUser({ userId: user.id, isDeleted: !user.isDeleted });
    if (res.success) {
      setFeedback({ type: "success", text: res.message });
      fetchUsers(page);
    } else {
      setFeedback({ type: "error", text: res.error });
    }
  };

  const handleToggleVerify = async (user: AdminUserItem) => {
    setFeedback(null);
    const res = await updateAdminUser({ userId: user.id, isVerified: !user.isVerified });
    if (res.success) {
      setFeedback({ type: "success", text: res.message });
      fetchUsers(page);
    } else {
      setFeedback({ type: "error", text: res.error });
    }
  };

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProvisioning(true);
    setFeedback(null);
    try {
      const res = await createAdminProvisionedUser({
        name: provName,
        email: provEmail,
        password: provPassword,
        role: provRole,
        institutionId: provInst,
        designation: provDesignation || undefined,
      });
      if (res.success) {
        setFeedback({ type: "success", text: res.message });
        setShowProvisionModal(false);
        setProvName("");
        setProvEmail("");
        setProvPassword("");
        setProvDesignation("");
        fetchUsers(1);
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    } finally {
      setIsProvisioning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep">
            User &amp; Role <em>Governance</em>
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {totalCount} total accounts across all institutions. Provision officers, adjust roles, or suspend access.
          </p>
        </div>

        <button
          onClick={() => setShowProvisionModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Provision Officer / Admin</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="p-1 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchUsers(1)}
            placeholder="Search by name, email, or designation..."
            className="w-full pl-10 pr-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            fetchUsers(1, search, e.target.value, instFilter, statusFilter);
          }}
          className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Roles</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>

        <select
          value={instFilter}
          onChange={(e) => {
            setInstFilter(e.target.value);
            fetchUsers(1, search, roleFilter, e.target.value, statusFilter);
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

        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value as "all" | "active" | "suspended";
              setStatusFilter(val);
              fetchUsers(1, search, roleFilter, instFilter, val);
            }}
            className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <button
            onClick={() => fetchUsers(1)}
            disabled={isPending}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Filter"}
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-stone-200/80 bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Institution</th>
                <th className="py-3.5 px-4">Verification &amp; 2FA</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-stone-500">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-stone-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-deep">{u.name}</p>
                      <p className="text-xs text-stone-500">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-deep focus:outline-none focus:ring-2 focus:ring-primary-500"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex px-2.5 py-1 rounded-md bg-stone-100 text-stone-700 text-xs font-semibold">
                        {u.institutionId}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleVerify(u)}
                          title="Toggle verification status"
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            u.isVerified
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {u.isVerified ? "Verified" : "Pending"}
                        </button>
                        {u.twoFactorEnabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-purple-50 text-plum text-[11px] font-semibold">
                            <Shield className="w-3 h-3" /> 2FA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                          u.isDeleted
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        }`}
                      >
                        {u.isDeleted ? "Suspended" : "Active"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleToggleSuspend(u)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          u.isDeleted
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        {u.isDeleted ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5" /> Suspend
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-600">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} users)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1 || isPending}
              onClick={() => fetchUsers(page - 1)}
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={page >= totalPages || isPending}
              onClick={() => fetchUsers(page + 1)}
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Provision Officer / Admin Modal */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-deep">Provision Governance Account</h3>
              <button
                onClick={() => setShowProvisionModal(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProvisionSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={provName}
                  onChange={(e) => setProvName(e.target.value)}
                  placeholder="Dr. Ananya Sharma"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Institutional Email</label>
                <input
                  type="email"
                  required
                  value={provEmail}
                  onChange={(e) => setProvEmail(e.target.value)}
                  placeholder="officer@university.edu"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Temporary Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={provPassword}
                  onChange={(e) => setProvPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Role</label>
                  <select
                    value={provRole}
                    onChange={(e) =>
                      setProvRole(
                        e.target.value as "alumni_relations_officer" | "administrator" | "placement_officer"
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="alumni_relations_officer">Alumni Officer</option>
                    <option value="placement_officer">Placement Officer</option>
                    <option value="administrator">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Institution Code</label>
                  <input
                    type="text"
                    required
                    value={provInst}
                    onChange={(e) => setProvInst(e.target.value.toUpperCase())}
                    placeholder="INST-001"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Designation (optional)</label>
                <input
                  type="text"
                  value={provDesignation}
                  onChange={(e) => setProvDesignation(e.target.value)}
                  placeholder="Director of Alumni Relations"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProvisionModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProvisioning}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isProvisioning && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
