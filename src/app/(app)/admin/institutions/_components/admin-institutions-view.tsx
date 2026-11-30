"use client";

import React, { useState } from "react";
import {
  Building2,
  Plus,
  Edit3,
  Users,
  Activity,
  MapPin,
  Clock,
  CheckCircle2,
  X,
  Loader2,
} from "lucide-react";
import { getAdminInstitutions, upsertInstitution } from "@/actions/admin";

interface InstitutionItem {
  id: string;
  name: string;
  code: string;
  domain: string;
  status: "active" | "inactive";
  officeLocation: string;
  officeHours: string;
  settings: {
    allowStudentScheduling: boolean;
    requireAdminVerification: boolean;
    maxPendingRequestsPerStudent: number;
    defaultMaxMentees: number;
  };
  userCount: number;
  activeMentorshipsCount: number;
  createdAt: string;
}

export function AdminInstitutionsView({
  initialInstitutions,
}: {
  initialInstitutions: InstitutionItem[];
}) {
  const [institutions, setInstitutions] = useState<InstitutionItem[]>(initialInstitutions);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [domain, setDomain] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [officeLocation, setOfficeLocation] = useState("Administration Hall, Suite 402");
  const [officeHours, setOfficeHours] = useState("Mon–Fri, 9:00 AM – 5:00 PM");
  const [allowStudentScheduling, setAllowStudentScheduling] = useState(true);
  const [requireAdminVerification, setRequireAdminVerification] = useState(true);
  const [maxPendingRequestsPerStudent, setMaxPendingRequestsPerStudent] = useState(3);
  const [defaultMaxMentees, setDefaultMaxMentees] = useState(2);

  const openCreateModal = () => {
    setEditingId(undefined);
    setName("");
    setCode("");
    setDomain("");
    setStatus("active");
    setOfficeLocation("Administration Hall, Suite 402");
    setOfficeHours("Mon–Fri, 9:00 AM – 5:00 PM");
    setAllowStudentScheduling(true);
    setRequireAdminVerification(true);
    setMaxPendingRequestsPerStudent(3);
    setDefaultMaxMentees(2);
    setShowModal(true);
  };

  const openEditModal = (inst: InstitutionItem) => {
    setEditingId(inst.id);
    setName(inst.name);
    setCode(inst.code);
    setDomain(inst.domain);
    setStatus(inst.status);
    setOfficeLocation(inst.officeLocation);
    setOfficeHours(inst.officeHours);
    setAllowStudentScheduling(inst.settings.allowStudentScheduling);
    setRequireAdminVerification(inst.settings.requireAdminVerification);
    setMaxPendingRequestsPerStudent(inst.settings.maxPendingRequestsPerStudent);
    setDefaultMaxMentees(inst.settings.defaultMaxMentees);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await upsertInstitution({
        id: editingId,
        name,
        code,
        domain: domain || undefined,
        status,
        officeLocation,
        officeHours,
        settings: {
          allowStudentScheduling,
          requireAdminVerification,
          maxPendingRequestsPerStudent: Number(maxPendingRequestsPerStudent),
          defaultMaxMentees: Number(defaultMaxMentees),
        },
      });
      if (res.success) {
        setFeedback({ type: "success", text: res.message });
        setShowModal(false);
        const refreshed = await getAdminInstitutions();
        if (refreshed.success) {
          setInstitutions(refreshed.institutions);
        }
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep">
            Institutions &amp; <em>Governance</em>
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Configure multi-tenant university instances, default mentor capacity, and verification policies.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Institution</span>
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

      {institutions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Building2 className="w-10 h-10 text-stone-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-deep">No Institutions Configured</h3>
          <p className="text-sm text-stone-500 mt-1">
            Create your first tenant institution to manage governance rules.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {institutions.map((inst) => (
            <div
              key={inst.id}
              className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-2xs flex flex-col justify-between space-y-5"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-primary-50 border border-primary-100 text-primary-600">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-deep">{inst.name}</h2>
                      <p className="text-xs text-stone-500 font-medium">
                        {inst.code} {inst.domain ? `· ${inst.domain}` : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                      inst.status === "active"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-stone-100 text-stone-600 border border-stone-200"
                    }`}
                  >
                    {inst.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-5">
                  <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-stone-500">
                      <Users className="w-3.5 h-3.5 text-primary-600" />
                      <span>Active Users</span>
                    </div>
                    <p className="text-xl font-bold text-deep mt-1">{inst.userCount}</p>
                  </div>
                  <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-stone-500">
                      <Activity className="w-3.5 h-3.5 text-plum" />
                      <span>Active Mentorships</span>
                    </div>
                    <p className="text-xl font-bold text-deep mt-1">{inst.activeMentorshipsCount}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-xs text-stone-600">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-stone-400" />
                    <span>{inst.officeLocation}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-stone-400" />
                    <span>{inst.officeHours}</span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-stone-100 grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-stone-700">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        inst.settings.requireAdminVerification ? "text-emerald-600" : "text-stone-300"
                      }`}
                    />
                    <span>Verification Required</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-stone-700">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        inst.settings.allowStudentScheduling ? "text-emerald-600" : "text-stone-300"
                      }`}
                    />
                    <span>Student Scheduling</span>
                  </div>
                  <div className="text-stone-600">
                    Max Pending Requests: <strong className="text-deep">{inst.settings.maxPendingRequestsPerStudent}</strong>
                  </div>
                  <div className="text-stone-600">
                    Default Max Mentees: <strong className="text-deep">{inst.settings.defaultMaxMentees}</strong>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => openEditModal(inst)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-deep transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Configure Policy</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upsert Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-stone-200 shadow-xl p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-deep">
                {editingId ? "Configure Institution" : "Add Tenant Institution"}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Institution Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Lovely Professional University"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Code</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="INST-001"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Email Domain</label>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="lpu.in"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "active" | "inactive")}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Office Location</label>
                  <input
                    type="text"
                    value={officeLocation}
                    onChange={(e) => setOfficeLocation(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Office Hours</label>
                  <input
                    type="text"
                    value={officeHours}
                    onChange={(e) => setOfficeHours(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Max Pending Requests / Student
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={maxPendingRequestsPerStudent}
                    onChange={(e) => setMaxPendingRequestsPerStudent(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Default Max Mentees / Mentor
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={defaultMaxMentees}
                    onChange={(e) => setDefaultMaxMentees(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireAdminVerification}
                    onChange={(e) => setRequireAdminVerification(e.target.checked)}
                    className="rounded border-stone-300 text-primary-600 focus:ring-primary-500"
                  />
                  <span>Require alumni degree verification before mentor activation</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowStudentScheduling}
                    onChange={(e) => setAllowStudentScheduling(e.target.checked)}
                    className="rounded border-stone-300 text-primary-600 focus:ring-primary-500"
                  />
                  <span>Allow students to request mentorship sessions</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? "Save Changes" : "Create Institution"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
