"use client";

import React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from "recharts";
import {
  Users,
  Building2,
  ShieldCheck,
  Activity,
  ArrowRight,
  UserPlus,
  FileText,
  GraduationCap,
  Briefcase,
  CheckCircle2,
  Clock,
} from "lucide-react";

interface AdminOverviewViewProps {
  admin: {
    id: string;
    name: string;
    email: string;
  };
  metrics: {
    totalActiveUsers: number;
    suspendedUsersCount: number;
    studentsCount: number;
    mentorsCount: number;
    officersCount: number;
    adminsCount: number;
    totalInstitutions: number;
    activeInstitutions: number;
    activeMentorships: number;
    terminatedMentorships: number;
    completedMentorships: number;
    pendingVerifications: number;
    verifiedVerifications: number;
    totalSessions: number;
  };
  roleDistribution: Array<{ name: string; count: number; fill: string }>;
  growthSeries: Array<{ month: string; users: number; mentorships: number }>;
  institutions: Array<{
    id: string;
    name: string;
    code: string;
    domain: string;
    status: string;
  }>;
  recentAudits: Array<{
    id: string;
    action: string;
    resource: string;
    resourceId: string;
    actorName: string;
    actorRole: string;
    institutionId: string;
    timestamp: string;
  }>;
}

function formatRelativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function AdminOverviewView({
  admin,
  metrics,
  roleDistribution,
  growthSeries,
  institutions,
  recentAudits,
}: AdminOverviewViewProps) {
  const kpis = [
    {
      label: "Active Platform Users",
      value: metrics.totalActiveUsers,
      sub: `${metrics.suspendedUsersCount} suspended`,
      icon: Users,
      tone: "bg-primary-50 text-primary-600 border-primary-100",
      href: "/admin/users",
    },
    {
      label: "Institutions",
      value: metrics.totalInstitutions,
      sub: `${metrics.activeInstitutions} active tenants`,
      icon: Building2,
      tone: "bg-purple-50 text-plum border-purple-100",
      href: "/admin/institutions",
    },
    {
      label: "Active Mentorships",
      value: metrics.activeMentorships,
      sub: `${metrics.completedMentorships} completed · ${metrics.totalSessions} sessions`,
      icon: Activity,
      tone: "bg-emerald-50 text-emerald-700 border-emerald-100",
      href: "/officer",
    },
    {
      label: "Pending Verifications",
      value: metrics.pendingVerifications,
      sub: `${metrics.verifiedVerifications} verified alumni`,
      icon: ShieldCheck,
      tone: "bg-amber-50 text-amber-700 border-amber-100",
      href: "/officer/verifications",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-stone-200/80 bg-white p-6 sm:p-8 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-50 border border-primary-200 text-primary-700 text-xs font-semibold mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Platform Administration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-deep tracking-tight">
            Welcome back, <em>{admin.name}</em>
          </h1>
          <p className="text-sm sm:text-base text-stone-600 mt-1.5 max-w-2xl">
            Live platform-wide telemetry across all institutions, user roles, mentorships, and compliance audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-2xs transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>Manage Users</span>
          </Link>
          <Link
            href="/admin/institutions"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-deep text-sm font-semibold transition-colors"
          >
            <Building2 className="w-4 h-4" />
            <span>Institutions</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="group rounded-2xl border border-stone-200/80 bg-white p-5 shadow-2xs hover:border-primary-200 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    {kpi.label}
                  </p>
                  <p className="text-3xl font-bold text-deep mt-2">{kpi.value}</p>
                  <p className="text-xs text-stone-500 mt-1.5">{kpi.sub}</p>
                </div>
                <div className={`p-2.5 rounded-xl border ${kpi.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-semibold text-primary-600">
                <span>View details</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 6-Month Platform Growth */}
        <div className="lg:col-span-7 rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-deep">6-Month Growth</h2>
              <p className="text-xs text-stone-500">New user registrations vs. mentorship pairings</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-stone-700">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-600" />
                Users
              </span>
              <span className="inline-flex items-center gap-1.5 text-stone-700">
                <span className="w-2.5 h-2.5 rounded-full bg-plum" />
                Mentorships
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growthSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminUsersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f58220" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f58220" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="adminMentorGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4c2a54" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#4c2a54" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee7e0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#78716c" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#78716c" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #eee7e0",
                    boxShadow: "0 4px 12px rgba(45,32,56,0.08)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="users"
                  name="New Users"
                  stroke="#f58220"
                  strokeWidth={2.5}
                  fill="url(#adminUsersGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="mentorships"
                  name="Mentorships"
                  stroke="#4c2a54"
                  strokeWidth={2.5}
                  fill="url(#adminMentorGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Role Distribution */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-deep">User Role Distribution</h2>
            <p className="text-xs text-stone-500">Active accounts across platform personas</p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={roleDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#78716c" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#78716c" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #eee7e0",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Accounts" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {roleDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-4 pt-4 border-t border-stone-100 text-xs">
            <div className="flex items-center gap-2 text-stone-600">
              <GraduationCap className="w-4 h-4 text-primary-600" />
              <span>Students: <strong className="text-deep">{metrics.studentsCount}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-stone-600">
              <Briefcase className="w-4 h-4 text-plum" />
              <span>Mentors: <strong className="text-deep">{metrics.mentorsCount}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-stone-600">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              <span>Officers: <strong className="text-deep">{metrics.officersCount}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-stone-600">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Admins: <strong className="text-deep">{metrics.adminsCount}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Institutions & Recent Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Institutions Summary */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-deep">Tenant Institutions</h2>
              <p className="text-xs text-stone-500">Configured campus & university tenants</p>
            </div>
            <Link
              href="/admin/institutions"
              className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {institutions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-sm text-stone-500">
              No institutions configured yet.{" "}
              <Link href="/admin/institutions" className="text-primary-600 font-semibold underline">
                Add one
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {institutions.map((inst) => (
                <div
                  key={inst.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-stone-200/70 bg-stone-50/50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-deep truncate">{inst.name}</p>
                    <p className="text-xs text-stone-500">
                      {inst.code} {inst.domain ? `· ${inst.domain}` : ""}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                      inst.status === "active"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-stone-100 text-stone-600 border border-stone-200"
                    }`}
                  >
                    {inst.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent System Audit Events */}
        <div className="lg:col-span-7 rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-deep">Recent Audit Events</h2>
              <p className="text-xs text-stone-500">Latest governance & security actions recorded in MongoDB</p>
            </div>
            <Link
              href="/admin/audit"
              className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
            >
              <span>Full log</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentAudits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-sm text-stone-500">
              No audit entries recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {recentAudits.map((log) => (
                <div key={log.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-primary-50 text-primary-600 shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-deep truncate">{log.action}</p>
                      <p className="text-xs text-stone-500 truncate">
                        {log.actorName} ({log.actorRole}) · {log.resource} · {log.institutionId}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-stone-400 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    {formatRelativeTime(log.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
