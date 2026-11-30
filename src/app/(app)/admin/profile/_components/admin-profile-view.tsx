"use client";

import React, { useState } from "react";
import {
  Shield,
  KeyRound,
  UserCheck,
  FileText,
  Clock,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { updateAdminProfile, updateAdminPassword } from "@/actions/admin";

interface AdminProfileViewProps {
  admin: {
    id: string;
    name: string;
    email: string;
    role: string;
    designation: string;
    avatarUrl: string;
    institutionId: string;
    twoFactorEnabled: boolean;
    createdAt: string;
    stats: {
      totalUsersManaged: number;
      totalInstitutions: number;
      actionsLogged: number;
    };
  };
  recentActions: Array<{
    id: string;
    action: string;
    resource: string;
    resourceId: string;
    timestamp: string;
  }>;
}

export function AdminProfileView({ admin, recentActions }: AdminProfileViewProps) {
  const [name, setName] = useState(admin.name);
  const [designation, setDesignation] = useState(admin.designation);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await updateAdminProfile({ name, designation });
      if (res.success) {
        setProfileMsg({ type: "success", text: res.message });
      } else {
        setProfileMsg({ type: "error", text: res.error });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: "error", text: "New passwords do not match." });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await updateAdminPassword({ currentPassword, newPassword });
      if (res.success) {
        setPasswordMsg({ type: "success", text: res.message });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPasswordMsg({ type: "error", text: res.error });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-deep">
          Administrator <em>Profile &amp; Security</em>
        </h1>
        <p className="text-sm text-stone-600 mt-1">
          Manage your account identity, password credentials, and recent administrative audit history.
        </p>
      </div>

      {/* Summary Banner */}
      <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-100 border border-primary-200 text-primary-700 font-bold text-lg flex items-center justify-center">
            {name
              .split(/\s+/)
              .map((p) => p[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-bold text-deep">{name}</h2>
            <p className="text-xs text-stone-500">
              {admin.email} · {admin.institutionId}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-[11px] font-semibold">
                <Shield className="w-3 h-3" /> {admin.role}
              </span>
              {admin.twoFactorEnabled && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" /> 2FA Enabled
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="px-4 py-2.5 rounded-xl bg-stone-50 border border-stone-100">
            <p className="text-lg font-bold text-deep">{admin.stats.totalUsersManaged}</p>
            <p className="text-[11px] text-stone-500 font-medium">Users</p>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-stone-50 border border-stone-100">
            <p className="text-lg font-bold text-deep">{admin.stats.totalInstitutions}</p>
            <p className="text-[11px] text-stone-500 font-medium">Institutions</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Form */}
        <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-primary-600" />
            <h3 className="text-base font-bold text-deep">Identity Details</h3>
          </div>

          {profileMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                profileMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {profileMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save Profile</span>
            </button>
          </form>
        </div>

        {/* Password Form */}
        <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary-600" />
            <h3 className="text-base font-bold text-deep">Update Password</h3>
          </div>

          {passwordMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                passwordMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {passwordMsg.text}
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Change Password</span>
            </button>
          </form>
        </div>
      </div>

      {/* Personal Audit History */}
      <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary-600" />
          <h3 className="text-base font-bold text-deep">Your Recent Admin Actions</h3>
        </div>

        {recentActions.length === 0 ? (
          <p className="text-sm text-stone-500">No recent actions recorded for your account.</p>
        ) : (
          <div className="divide-y divide-stone-100">
            {recentActions.map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span className="font-semibold text-deep">{act.action}</span>
                  <span className="text-stone-500 text-xs ml-2">
                    {act.resource} {act.resourceId ? `· ${act.resourceId}` : ""}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(act.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
