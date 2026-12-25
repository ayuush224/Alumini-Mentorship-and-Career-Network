"use client";

import React, { useState, useTransition } from "react";
import {
  Plus,
  Trash2,
  ExternalLink,
  X,
} from "lucide-react";
import {
  addStudentSocialLink,
  removeStudentSocialLink,
  addStudentOtherLink,
  removeStudentOtherLink,
  updateStudentCodingProfiles,
} from "@/actions/profile";
import { ModalPortal } from "@/components/shared/modal-portal";
import { useToast } from "@/components/shared/toast-provider";

export interface StudentLinksCardProps {
  initialCodingProfiles?: Array<{
    platform: string;
    username?: string;
    url?: string;
    synced?: boolean;
  }>;
  initialSocialLinks?: Array<{
    platform: string;
    url: string;
  }>;
  initialOtherLinks?: Array<{
    title: string;
    url: string;
  }>;
}

export function StudentLinksCard({
  initialCodingProfiles = [{ platform: "LeetCode", username: "", synced: true }],
  initialSocialLinks = [],
  initialOtherLinks = [],
}: StudentLinksCardProps) {
  const { showToast } = useToast();
  const [codingProfiles, setCodingProfiles] = useState(initialCodingProfiles);
  const [socialLinks, setSocialLinks] = useState(initialSocialLinks);
  const [otherLinks, setOtherLinks] = useState(initialOtherLinks);
  const [isPending, startTransition] = useTransition();

  const normalizeSafeHttpUrl = (rawUrl: string): string | null => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const isSafeHttpUrl = (rawUrl: string): boolean => normalizeSafeHttpUrl(rawUrl) !== null;

  const [showSocialModal, setShowSocialModal] = useState(false);
  const [socialPlatform, setSocialPlatform] = useState("LinkedIn");
  const [socialUrl, setSocialUrl] = useState("");

  const [showOtherModal, setShowOtherModal] = useState(false);
  const [otherTitle, setOtherTitle] = useState("");
  const [otherUrl, setOtherUrl] = useState("");

  const [showLeetCodeModal, setShowLeetCodeModal] = useState(false);
  const leetCodeProfile = codingProfiles.find(
    (c) => c.platform.toLowerCase() === "leetcode"
  ) || {
    platform: "LeetCode",
    username: "",
    synced: true,
  };
  const [leetCodeUsername, setLeetCodeUsername] = useState(leetCodeProfile.username || "");

  const handleSaveLeetCode = () => {
    const trimmed = leetCodeUsername.trim();
    const previous = codingProfiles;
    const updated = codingProfiles.map((c) =>
      c.platform.toLowerCase() === "leetcode"
        ? { ...c, username: trimmed, synced: Boolean(trimmed) }
        : c
    );
    if (!updated.some((c) => c.platform.toLowerCase() === "leetcode")) {
      updated.push({ platform: "LeetCode", username: trimmed, synced: Boolean(trimmed) });
    }
    setCodingProfiles(updated);
    setShowLeetCodeModal(false);

    startTransition(async () => {
      try {
        const res = await updateStudentCodingProfiles(updated);
        if (res && "success" in res && !res.success) {
          setCodingProfiles(previous);
          showToast({ variant: "error", message: res.error || "Failed to update LeetCode profile." });
        } else {
          showToast({ variant: "success", message: "Coding profile saved." });
        }
      } catch {
        setCodingProfiles(previous);
        showToast({ variant: "error", message: "Failed to update LeetCode profile." });
      }
    });
  };

  const handleAddSocial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socialUrl.trim()) return;
    const platform = socialPlatform.trim() || "LinkedIn";
    const url = normalizeSafeHttpUrl(socialUrl);
    if (!url) {
      showToast({ variant: "error", message: "Please enter a valid http:// or https:// URL." });
      return;
    }
    const previous = socialLinks;
    const updated = [...socialLinks, { platform, url }];
    setSocialLinks(updated);
    setShowSocialModal(false);
    setSocialUrl("");

    startTransition(async () => {
      try {
        const res = await addStudentSocialLink(platform, url);
        if (res && "success" in res && !res.success) {
          setSocialLinks(previous);
          showToast({ variant: "error", message: res.error || "Failed to save social link." });
        } else {
          showToast({ variant: "success", message: `${platform} link added.` });
        }
      } catch {
        setSocialLinks(previous);
        showToast({ variant: "error", message: "Failed to save social link." });
      }
    });
  };

  const handleDeleteSocial = (url: string) => {
    const previous = socialLinks;
    setSocialLinks(socialLinks.filter((l) => l.url !== url));

    startTransition(async () => {
      try {
        const res = await removeStudentSocialLink(url);
        if (res && "success" in res && !res.success) {
          setSocialLinks(previous);
          showToast({ variant: "error", message: res.error || "Failed to remove link." });
        }
      } catch {
        setSocialLinks(previous);
        showToast({ variant: "error", message: "Failed to remove link." });
      }
    });
  };

  const handleAddOther = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otherUrl.trim()) return;
    const title = otherTitle.trim() || "Website";
    const url = normalizeSafeHttpUrl(otherUrl);
    if (!url) {
      showToast({ variant: "error", message: "Please enter a valid http:// or https:// URL." });
      return;
    }
    const previous = otherLinks;
    setOtherLinks([...otherLinks, { title, url }]);
    setShowOtherModal(false);
    setOtherTitle("");
    setOtherUrl("");

    startTransition(async () => {
      try {
        const res = await addStudentOtherLink(title, url);
        if (res && "success" in res && !res.success) {
          setOtherLinks(previous);
          showToast({ variant: "error", message: res.error || "Failed to save link." });
        } else {
          showToast({ variant: "success", message: `${title} saved.` });
        }
      } catch {
        setOtherLinks(previous);
        showToast({ variant: "error", message: "Failed to save link." });
      }
    });
  };

  const handleDeleteOther = (url: string) => {
    const previous = otherLinks;
    setOtherLinks(otherLinks.filter((l) => l.url !== url));

    startTransition(async () => {
      try {
        const res = await removeStudentOtherLink(url);
        if (res && "success" in res && !res.success) {
          setOtherLinks(previous);
          showToast({ variant: "error", message: res.error || "Failed to remove link." });
        }
      } catch {
        setOtherLinks(previous);
        showToast({ variant: "error", message: "Failed to remove link." });
      }
    });
  };

  return (
    <>
      <section className="bg-white rounded-2xl border border-[#E6DDD0] divide-y divide-[#EFE7DA] text-deep">
        {/* 1. Coding Profiles */}
        <div className="p-5 sm:p-6 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-serif text-base font-medium text-deep">
              Coding profiles
            </h2>
            <button
              type="button"
              onClick={() => setShowLeetCodeModal(true)}
              className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
            >
              {leetCodeProfile.username ? "Edit" : "+ Connect"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLeetCodeModal(true)}
            className="w-full flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-[#FCF9F4] border border-[#E6DDD0] hover:border-deep/30 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
                <path
                  fill="#22142B"
                  d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z"
                />
                <path
                  fill="#E56A13"
                  d="M9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114z"
                />
              </svg>
              <span className="text-xs font-medium text-deep">LeetCode</span>
              {leetCodeProfile.username && (
                <span className="text-xs text-muted truncate">
                  @{leetCodeProfile.username}
                </span>
              )}
            </div>
            {/* <span className="text-[11px] font-medium text-primary-700 shrink-0">
              {leetCodeProfile.username ? "Connected" : "Add handle"}
            </span> */}
          </button>
        </div>

        {/* 2. Social Links */}
        <div className="p-5 sm:p-6 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-serif text-base font-medium text-deep">
              Social profiles
            </h2>
            <button
              type="button"
              onClick={() => setShowSocialModal(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {socialLinks.length > 0 ? (
            <div className="divide-y divide-[#EFE7DA]">
              {socialLinks.map((link, idx) => (
                <div
                  key={idx}
                  className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2 text-xs"
                >
                  <a
                    href={isSafeHttpUrl(link.url) ? link.url : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 min-w-0 group"
                  >
                    <span className="font-medium text-deep group-hover:text-primary-700 transition-colors shrink-0">
                      {link.platform}
                    </span>
                    <span className="text-muted truncate">{link.url}</span>
                    <ExternalLink className="w-3 h-3 text-muted group-hover:text-primary-700 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteSocial(link.url)}
                    className="p-1 rounded-full text-muted hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                    title="Remove link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">
              No social profiles added yet.
            </p>
          )}
        </div>

        {/* 3. Other Links */}
        <div className="p-5 sm:p-6 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-serif text-base font-medium text-deep">
              Portfolio &amp; links
            </h2>
            <button
              type="button"
              onClick={() => setShowOtherModal(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {otherLinks.length > 0 ? (
            <div className="divide-y divide-[#EFE7DA]">
              {otherLinks.map((link, idx) => (
                <div
                  key={idx}
                  className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2 text-xs"
                >
                  <a
                    href={isSafeHttpUrl(link.url) ? link.url : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 min-w-0 group"
                  >
                    <span className="font-medium text-deep group-hover:text-primary-700 transition-colors shrink-0">
                      {link.title}
                    </span>
                    <span className="text-muted truncate">{link.url}</span>
                    <ExternalLink className="w-3 h-3 text-muted group-hover:text-primary-700 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteOther(link.url)}
                    className="p-1 rounded-full text-muted hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                    title="Remove link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">
              Add a personal portfolio, blog, or resume URL.
            </p>
          )}
        </div>
      </section>

      {/* LEETCODE CONFIG MODAL */}
      {showLeetCodeModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
              onClick={() => setShowLeetCodeModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="LeetCode profile"
              className="alma-pop-in relative z-10 bg-white rounded-2xl border border-[#E6DDD0] max-w-sm w-full p-6 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.24)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-3">
                <h3 className="font-serif text-lg font-medium text-deep">LeetCode profile</h3>
                <button
                  type="button"
                  onClick={() => setShowLeetCodeModal(false)}
                  className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    LeetCode username
                  </label>
                  <input
                    type="text"
                    value={leetCodeUsername}
                    onChange={(e) => setLeetCodeUsername(e.target.value)}
                    placeholder="e.g. ayush_kumar"
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowLeetCodeModal(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveLeetCode}
                    disabled={isPending || !leetCodeUsername.trim()}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Save handle
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ADD SOCIAL LINK MODAL */}
      {showSocialModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
              onClick={() => setShowSocialModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Add social link"
              className="alma-pop-in relative z-10 bg-white rounded-2xl border border-[#E6DDD0] max-w-sm w-full p-6 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.24)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-3">
                <h3 className="font-serif text-lg font-medium text-deep">Add social profile</h3>
                <button
                  type="button"
                  onClick={() => setShowSocialModal(false)}
                  className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddSocial} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Platform
                  </label>
                  <select
                    value={socialPlatform}
                    onChange={(e) => setSocialPlatform(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep focus:bg-white focus:outline-none focus:border-primary-600"
                  >
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="GitHub">GitHub</option>
                    <option value="Twitter">X / Twitter</option>
                    <option value="Discord">Discord</option>
                    <option value="YouTube">YouTube</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Profile URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={socialUrl}
                    onChange={(e) => setSocialUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSocialModal(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !socialUrl.trim()}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Add link
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ADD OTHER LINK MODAL */}
      {showOtherModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
              onClick={() => setShowOtherModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Add portfolio or custom link"
              className="alma-pop-in relative z-10 bg-white rounded-2xl border border-[#E6DDD0] max-w-sm w-full p-6 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.24)] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-3">
                <h3 className="font-serif text-lg font-medium text-deep">Add portfolio link</h3>
                <button
                  type="button"
                  onClick={() => setShowOtherModal(false)}
                  className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddOther} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={otherTitle}
                    onChange={(e) => setOtherTitle(e.target.value)}
                    placeholder="e.g. Personal portfolio, Blog"
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-deep mb-1.5">
                    URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={otherUrl}
                    onChange={(e) => setOtherUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowOtherModal(false)}
                    className="px-4 py-1.5 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-xs font-medium text-deep cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !otherUrl.trim()}
                    className="px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Add link
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
