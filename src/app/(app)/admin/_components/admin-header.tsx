"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Users,
  Building2,
  FileText,
  User,
  LogOut,
  Loader2,
  Shield,
  ChevronDown,
  ArrowUpRight,
} from "lucide-react";

interface AdminHeaderProps {
  user: {
    name?: string;
    role?: string;
    avatarUrl?: string;
  };
  totalUsersCount?: number;
  institutionsCount?: number;
}

export function AdminHeader({
  user,
  totalUsersCount = 0,
  institutionsCount = 0,
}: AdminHeaderProps) {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingOut(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  };

  const tabs = [
    { label: "Overview", href: "/admin", icon: LayoutGrid },
    {
      label: "Users",
      href: "/admin/users",
      icon: Users,
      badge: totalUsersCount > 0 ? totalUsersCount : undefined,
    },
    {
      label: "Institutions",
      href: "/admin/institutions",
      icon: Building2,
      badge: institutionsCount > 0 ? institutionsCount : undefined,
    },
    { label: "Audit Logs", href: "/admin/audit", icon: FileText },
    { label: "Profile", href: "/admin/profile", icon: User },
  ];

  const displayName =
    !user.name || user.name === "Platform Administrator" ? "Admin" : user.name;

  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[68px] flex items-center justify-between gap-3">
        {/* Left: Brand Logo & Navigation Tabs */}
        <div className="flex items-center gap-3 lg:gap-5 min-w-0">
          <Link
            href="/admin"
            className="inline-flex items-center group shrink-0 focus:outline-none"
            title="Alma · Admin Portal"
          >
            <Image
              src="/modern-alumni-logo.png"
              alt="Alma · Alumni Mentorship Network"
              width={132}
              height={44}
              priority
              className="h-8 sm:h-9 w-auto object-contain transition-transform duration-150 group-hover:scale-[1.02]"
            />
          </Link>

          <nav className="flex items-center gap-1 sm:gap-1.5 flex-wrap py-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive =
                pathname === tab.href ||
                (tab.href !== "/admin" && pathname.startsWith(`${tab.href}/`));

              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch={true}
                  className={`px-2.5 lg:px-3 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-150 ease-out flex items-center gap-1.5 whitespace-nowrap shrink-0 relative active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:outline-none focus-visible:ring-offset-1 ${
                    isActive
                      ? "bg-primary-50 text-primary-600 shadow-2xs"
                      : "text-slate-600 hover:text-deep hover:bg-slate-100/70"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? "text-primary-600" : "text-slate-500"}`} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                      {tab.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Admin Portal Badge & Profile User Menu */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/officer"
            className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold transition-colors"
            title="Open Officer Governance View"
          >
            <span>Officer View</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-stone-500" />
          </Link>

          <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-primary-200 text-primary-600 text-xs font-semibold shadow-2xs">
            <Shield className="w-3.5 h-3.5 text-primary-600" />
            <span>Admin Portal</span>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/admin/profile"
              className="flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-full hover:bg-slate-100/70 transition-colors"
              title="View & Edit Admin Profile"
            >
              {user.avatarUrl ? (
                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-primary-200">
                  <Image src={user.avatarUrl} alt="Admin avatar" fill className="object-cover" sizes="32px" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary-100 border border-primary-200 text-primary-700 font-bold text-xs flex items-center justify-center">
                  {initials}
                </div>
              )}
              <span className="hidden sm:inline text-sm font-medium text-deep">
                {displayName}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:inline" />
            </Link>

            <form action="/api/v1/auth/logout" method="POST" onSubmit={handleLogout}>
              <button
                type="submit"
                disabled={isLoggingOut}
                title="Sign out"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoggingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
  );
}
