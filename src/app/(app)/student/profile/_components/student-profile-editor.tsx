"use client";

import React, { useState, useTransition } from "react";
import {
  Award,
  ExternalLink,
  GitBranch,
  Plus,
  Trash2,
  X,
  Loader2,
  Check,
} from "lucide-react";
import { ImageUpload } from "@/components/shared/ImageUpload";
import { ModalPortal } from "@/components/shared/modal-portal";
import { useToast } from "@/components/shared/toast-provider";
import { StudentLinksCard } from "./student-links-card";
import {
  updateAvatarUrl,
  updateBannerUrl,
  updateStudentBio,
  updateStudentEducation,
  addStudentSkill,
  removeStudentSkill,
  addStudentProject,
  deleteStudentProject,
  addStudentExperience,
  deleteStudentExperience,
} from "@/actions/profile";

export interface StudentProfileData {
  name: string;
  email?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bio?: string;
  major?: string;
  graduationYear?: number;
  cgpa?: number;
  totalPoints: number;
  skills: string[];
  projects: Array<{
    title: string;
    description?: string;
    liveLink?: string;
    githubLink?: string;
    techStack: string[];
  }>;
  experience: Array<{
    role: string;
    company: string;
    startDate?: string;
    endDate?: string;
    current?: boolean;
    description?: string;
  }>;
  codingProfiles?: Array<{
    platform: string;
    username?: string;
    url?: string;
    synced?: boolean;
  }>;
  socialLinks?: Array<{
    platform: string;
    url: string;
  }>;
  otherLinks?: Array<{
    title: string;
    url: string;
  }>;
}

export interface StudentProfileUpcomingSession {
  id: string;
  title: string;
  date: string;
  time: string;
  durationMinutes: number;
  mentorName: string;
  isCohort?: boolean;
  location?: string;
}

export function StudentProfileEditor({
  initialData,
}: {
  initialData: StudentProfileData;
  upcomingSessions?: StudentProfileUpcomingSession[];
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<StudentProfileData>(initialData);
  const [isPending, startTransition] = useTransition();

  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(data.bio || "");

  const [editingEducation, setEditingEducation] = useState(false);
  const [eduMajor, setEduMajor] = useState(data.major || "");
  const [eduGradYear, setEduGradYear] = useState(
    data.graduationYear || new Date().getFullYear() + 2
  );
  const [eduCgpa, setEduCgpa] = useState<number | string>(
    data.cgpa !== undefined ? data.cgpa : ""
  );

  const [newSkill, setNewSkill] = useState("");
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [projectForm, setProjectForm] = useState({
    title: "",
    description: "",
    liveLink: "",
    githubLink: "",
    techStack: "",
  });

  const [showAddExpModal, setShowAddExpModal] = useState(false);
  const [expForm, setExpForm] = useState({
    role: "",
    company: "",
    startDate: "",
    endDate: "",
    current: false,
    description: "",
  });

  const handleBannerUpload = async (url: string, publicId?: string) => {
    setData((prev) => ({ ...prev, bannerUrl: url }));
    await updateBannerUrl(url, publicId);
    showToast({ variant: "success", message: "Cover banner updated." });
  };

  const handleAvatarUpload = async (url: string, publicId?: string) => {
    setData((prev) => ({ ...prev, avatarUrl: url }));
    await updateAvatarUrl(url, publicId);
    showToast({ variant: "success", message: "Profile photo updated." });
  };

  const handleSaveBio = () => {
    startTransition(async () => {
      await updateStudentBio(bioInput);
      setData((prev) => ({ ...prev, bio: bioInput }));
      setEditingBio(false);
      showToast({ variant: "success", message: "About section saved." });
    });
  };

  const handleSaveEducation = () => {
    startTransition(async () => {
      await updateStudentEducation({
        major: eduMajor,
        graduationYear: Number(eduGradYear),
        cgpa: Number(eduCgpa),
      });
      setData((prev) => ({
        ...prev,
        major: eduMajor,
        graduationYear: Number(eduGradYear),
        cgpa: Number(eduCgpa),
      }));
      setEditingEducation(false);
      showToast({ variant: "success", message: "Education details updated." });
    });
  };

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (data.skills.includes(trimmed)) {
      showToast({ variant: "info", message: `"${trimmed}" is already on your profile.` });
      return;
    }

    startTransition(async () => {
      await addStudentSkill(trimmed);
      setData((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
      setNewSkill("");
      showToast({ variant: "success", message: `Added "${trimmed}".` });
    });
  };

  const handleRemoveSkill = (skill: string) => {
    startTransition(async () => {
      await removeStudentSkill(skill);
      setData((prev) => ({ ...prev, skills: prev.skills.filter((s) => s !== skill) }));
    });
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title.trim()) return;

    const stack = projectForm.techStack
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const newProj = {
      title: projectForm.title.trim(),
      description: projectForm.description.trim(),
      liveLink: projectForm.liveLink.trim(),
      githubLink: projectForm.githubLink.trim(),
      techStack: stack,
    };

    startTransition(async () => {
      await addStudentProject(newProj);
      setData((prev) => ({
        ...prev,
        projects: [newProj, ...prev.projects],
      }));
      setProjectForm({
        title: "",
        description: "",
        liveLink: "",
        githubLink: "",
        techStack: "",
      });
      setShowAddProjectModal(false);
      showToast({ variant: "success", message: `Project "${newProj.title}" added.` });
    });
  };

  const handleDeleteProject = (title: string) => {
    startTransition(async () => {
      await deleteStudentProject(title);
      setData((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.title !== title),
      }));
      showToast({ variant: "info", message: `Removed "${title}".` });
    });
  };

  const handleAddExperience = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.role.trim() || !expForm.company.trim()) return;

    const newExp = {
      role: expForm.role.trim(),
      company: expForm.company.trim(),
      startDate: expForm.startDate,
      endDate: expForm.current ? undefined : expForm.endDate,
      current: expForm.current,
      description: expForm.description.trim(),
    };

    startTransition(async () => {
      await addStudentExperience(newExp);
      setData((prev) => ({
        ...prev,
        experience: [newExp, ...prev.experience],
      }));
      setExpForm({
        role: "",
        company: "",
        startDate: "",
        endDate: "",
        current: false,
        description: "",
      });
      setShowAddExpModal(false);
      showToast({ variant: "success", message: "Experience added." });
    });
  };

  const handleDeleteExperience = (company: string, role: string) => {
    startTransition(async () => {
      await deleteStudentExperience(company, role);
      setData((prev) => ({
        ...prev,
        experience: prev.experience.filter(
          (e) => !(e.company === company && e.role === role)
        ),
      }));
      showToast({ variant: "info", message: "Experience removed." });
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* =====================================================================
          HERO IDENTITY CARD
      ====================================================================== */}
      <section className="alma-enter bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
        <div className="relative">
          <ImageUpload
            variant="banner"
            currentUrl={data.bannerUrl}
            onUploadSuccess={handleBannerUpload}
            label="Profile Banner"
            className="rounded-none border-0 aspect-[16/9] sm:aspect-[3.8/1] max-h-56"
          />
        </div>

        <div className="px-6 py-5 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-16">
            <div className="flex items-end gap-4 sm:gap-5 min-w-0">
              <div className="relative z-10 shrink-0">
                <ImageUpload
                  variant="avatar"
                  currentUrl={data.avatarUrl}
                  onUploadSuccess={handleAvatarUpload}
                  label={data.name}
                  className="w-24 h-24 sm:w-28 sm:h-28 border-4 border-white shadow-md bg-[#EFE7DA]"
                />
              </div>

              <div className="pb-1 min-w-0">
                <h1 className="text-2xl sm:text-3xl font-medium font-serif text-deep tracking-tight truncate">
                  {data.name}
                </h1>
                <p className="text-sm text-body mt-0.5 truncate">
                  {data.major || "Undergraduate Student"} &middot; Class of{" "}
                  {data.graduationYear || 2028}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="px-3.5 py-1.5 rounded-full bg-[#FAF6F0] border border-[#E6DDD0] flex items-center gap-2 text-xs">
                <span className="text-muted font-medium">CGPA</span>
                <span className="font-semibold text-deep tabular-nums">
                  {data.cgpa !== undefined && data.cgpa !== null
                    ? Number(data.cgpa).toFixed(1)
                    : "—"}
                </span>
              </div>
              {data.totalPoints > 0 && (
                <div className="px-3.5 py-1.5 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] flex items-center gap-1.5 text-deep font-medium text-xs tabular-nums">
                  <Award className="w-3.5 h-3.5 text-primary-700" />
                  <span>{data.totalPoints} pts</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          TWO-COLUMN EDITORIAL PROFILE BODY
      ====================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 COLS): ABOUT, WORK EXPERIENCE, FEATURED PROJECTS */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. About */}
          <section className="bg-white rounded-2xl border border-[#E6DDD0] p-6 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-deep">About</h2>
              {!editingBio && (
                <button
                  type="button"
                  onClick={() => setEditingBio(true)}
                  className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>

            {editingBio ? (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Share your academic background, engineering interests, and what mentorship guidance you're seeking..."
                  className="w-full p-3.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBioInput(data.bio || "");
                      setEditingBio(false);
                    }}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveBio}
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    {isPending ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>Save</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-body leading-relaxed whitespace-pre-line">
                {data.bio || "Add a short summary about your background and career focus."}
              </p>
            )}
          </section>

          {/* 2. Work Experience */}
          <section className="bg-white rounded-2xl border border-[#E6DDD0] p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-deep">
                Work experience
              </h2>
              <button
                type="button"
                onClick={() => setShowAddExpModal(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add role</span>
              </button>
            </div>

            {data.experience && data.experience.length > 0 ? (
              <div className="divide-y divide-[#EFE7DA]">
                {data.experience.map((exp, idx) => (
                  <div
                    key={idx}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="text-sm font-medium text-deep">{exp.role}</h3>
                        <span className="text-xs text-muted tabular-nums">
                          {exp.startDate
                            ? new Date(exp.startDate).toLocaleDateString("en-US", {
                                month: "short",
                                year: "numeric",
                              })
                            : ""}
                          {exp.startDate ? " – " : ""}
                          {exp.current
                            ? "Present"
                            : exp.endDate
                            ? new Date(exp.endDate).toLocaleDateString("en-US", {
                                month: "short",
                                year: "numeric",
                              })
                            : exp.startDate
                            ? "Present"
                            : ""}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-body">{exp.company}</p>
                      {exp.description && (
                        <p className="text-xs sm:text-sm text-body pt-1 leading-relaxed">
                          {exp.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteExperience(exp.company, exp.role)}
                      className="p-1.5 rounded-full text-muted hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                      title="Delete experience"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted py-2">
                No internships or roles listed yet. Add internships, research, or campus positions.
              </p>
            )}
          </section>

          {/* 3. Featured Projects */}
          <section className="bg-white rounded-2xl border border-[#E6DDD0] p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-deep">
                Featured projects
              </h2>
              <button
                type="button"
                onClick={() => setShowAddProjectModal(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add project</span>
              </button>
            </div>

            {data.projects && data.projects.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.projects.map((proj, idx) => (
                  <article
                    key={idx}
                    className="p-4 rounded-xl border border-[#E6DDD0] bg-[#FCF9F4] flex flex-col justify-between gap-3 hover:border-deep/25 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-base font-medium text-deep leading-snug">
                          {proj.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(proj.title)}
                          className="p-1 rounded-full text-muted hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {proj.description && (
                        <p className="text-xs text-body line-clamp-3 leading-relaxed">
                          {proj.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {proj.techStack && proj.techStack.length > 0 && (
                        <p className="text-[11px] text-muted leading-relaxed">
                          {proj.techStack.join(" · ")}
                        </p>
                      )}

                      {(proj.liveLink || proj.githubLink) && (
                        <div className="flex items-center gap-4 pt-2 border-t border-[#EFE7DA] text-xs">
                          {proj.liveLink && (
                            <a
                              href={proj.liveLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline underline-offset-4"
                            >
                              <span>Live demo</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {proj.githubLink && (
                            <a
                              href={proj.githubLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-body hover:text-deep hover:underline underline-offset-4"
                            >
                              <GitBranch className="w-3 h-3" />
                              <span>Repository</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted py-2">
                No projects showcased yet. Add capstone or personal builds to highlight your work.
              </p>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 COLS): EDUCATION, SKILLS, LINKS */}
        <div className="lg:col-span-5 space-y-6">
          {/* 4. Education */}
          <section className="bg-white rounded-2xl border border-[#E6DDD0] p-6 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-deep">
                Education
              </h2>
              {!editingEducation && (
                <button
                  type="button"
                  onClick={() => setEditingEducation(true)}
                  className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>

            {editingEducation ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-deep mb-1">
                    Major / Program
                  </label>
                  <input
                    type="text"
                    value={eduMajor}
                    onChange={(e) => setEduMajor(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1">
                      Grad year
                    </label>
                    <input
                      type="number"
                      value={eduGradYear}
                      onChange={(e) => setEduGradYear(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1">
                      CGPA (10 pt)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={eduCgpa}
                      onChange={(e) => setEduCgpa(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingEducation(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEducation}
                    disabled={isPending}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div>
                  <h3 className="text-sm font-medium text-deep">
                    {data.major || "Undergraduate Student"}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    University Affiliated Institute
                  </p>
                </div>
                <p className="text-xs text-body pt-2.5 border-t border-[#EFE7DA] tabular-nums">
                  Class of {data.graduationYear || 2028} &middot; CGPA{" "}
                  {data.cgpa !== undefined && data.cgpa !== null
                    ? Number(data.cgpa).toFixed(1)
                    : "—"}
                </p>
              </div>
            )}
          </section>

          {/* 5. Skills */}
          <section className="bg-white rounded-2xl border border-[#E6DDD0] p-6 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-deep">Skills</h2>
              <span className="text-xs text-muted tabular-nums">
                {data.skills?.length || 0} added
              </span>
            </div>

            <form onSubmit={handleAddSkill} className="flex gap-2">
              <input
                type="text"
                placeholder="Add skill (e.g. Next.js, Go, Docker)"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-xs text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600 transition-colors"
              />
              <button
                type="submit"
                disabled={!newSkill.trim() || isPending}
                className="px-4 py-2 rounded-full border border-[#E6DDD0] bg-[#FAF4EC] hover:bg-[#F3E9DA] disabled:opacity-50 text-primary-700 text-xs font-medium transition-colors cursor-pointer shrink-0"
              >
                Add
              </button>
            </form>

            {data.skills && data.skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {data.skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FCF9F4] border border-[#E6DDD0] text-deep text-xs font-medium"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-muted hover:text-deep transition-colors cursor-pointer"
                      title={`Remove ${skill}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">
                No skills added yet. Add skills to improve mentor recommendations.
              </p>
            )}
          </section>

          {/* 6. Coding Profiles & Links */}
          <StudentLinksCard
            initialCodingProfiles={data.codingProfiles}
            initialSocialLinks={data.socialLinks}
            initialOtherLinks={data.otherLinks}
          />
        </div>
      </div>

      {/* ADD PROJECT MODAL */}
      {showAddProjectModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
              onClick={() => setShowAddProjectModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Add featured project"
              className="alma-pop-in relative z-10 bg-white rounded-2xl border border-[#E6DDD0] max-w-lg w-full p-6 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.24)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-3">
                <h3 className="font-serif text-lg font-medium text-deep">
                  Add featured project
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddProjectModal(false)}
                  className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddProject} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Project title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Distributed Task Queue"
                    value={projectForm.title}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, title: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Briefly describe what the project builds and key architecture decisions..."
                    value={projectForm.description}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      Live demo link
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={projectForm.liveLink}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, liveLink: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      GitHub URL
                    </label>
                    <input
                      type="url"
                      placeholder="https://github.com/..."
                      value={projectForm.githubLink}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, githubLink: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Tech stack (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="TypeScript, Next.js, Redis, Docker"
                    value={projectForm.techStack}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, techStack: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFE7DA]">
                  <button
                    type="button"
                    onClick={() => setShowAddProjectModal(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Save project
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ADD WORK EXPERIENCE MODAL */}
      {showAddExpModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
              onClick={() => setShowAddExpModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Add work experience"
              className="alma-pop-in relative z-10 bg-white rounded-2xl border border-[#E6DDD0] max-w-lg w-full p-6 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.24)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-3">
                <h3 className="font-serif text-lg font-medium text-deep">
                  Add work experience
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddExpModal(false)}
                  className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddExperience} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      Role / Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Software Intern"
                      value={expForm.role}
                      onChange={(e) => setExpForm({ ...expForm, role: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      Company / Organization *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Infosys"
                      value={expForm.company}
                      onChange={(e) => setExpForm({ ...expForm, company: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      Start date
                    </label>
                    <input
                      type="date"
                      value={expForm.startDate}
                      onChange={(e) =>
                        setExpForm({ ...expForm, startDate: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-xs text-deep focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-deep mb-1.5">
                      End date
                    </label>
                    <input
                      type="date"
                      disabled={expForm.current}
                      value={expForm.endDate}
                      onChange={(e) => setExpForm({ ...expForm, endDate: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-xs text-deep disabled:opacity-50 focus:bg-white focus:outline-none focus:border-primary-600"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-body">
                  <input
                    type="checkbox"
                    checked={expForm.current}
                    onChange={(e) => setExpForm({ ...expForm, current: e.target.checked })}
                    className="rounded border-[#CBBBA4] text-primary-600 focus:ring-primary-600"
                  />
                  <span>I currently work here</span>
                </label>

                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Summary
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Key accomplishments, systems built, or technologies used..."
                    value={expForm.description}
                    onChange={(e) =>
                      setExpForm({ ...expForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFE7DA]">
                  <button
                    type="button"
                    onClick={() => setShowAddExpModal(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Save role
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
