import React from "react";
import Link from "next/link";
import { Compass, ArrowRight, Home, ShieldCheck } from "lucide-react";
import { StationeryBackdrop } from "@/components/marketing/stationery-backdrop";

export const metadata = {
  title: "Page Not Found | Alma",
  description: "The requested page could not be found on Alma.",
};

export default function NotFound() {
  return (
    <div className="min-h-screen alma-light-canvas relative flex flex-col items-center justify-center px-4 sm:px-6 py-12 text-deep selection:bg-primary-200 selection:text-deep">
      <StationeryBackdrop subtle />
      <div className="relative z-10 max-w-md w-full text-center space-y-6 bg-white/95 border border-[#E6DDD0] rounded-2xl p-8">
        {/* Brand mark */}
        <div className="inline-flex items-center gap-1 font-serif font-semibold text-3xl tracking-tight text-deep">
          <span>alma</span>
          <span className="text-primary-600 font-bold leading-none">.</span>
        </div>

        {/* Status Badge */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary-50 border border-primary-200 text-primary-700 text-xs font-semibold">
            <Compass className="w-3.5 h-3.5 text-primary-600" aria-hidden="true" />
            <span>Error 404 &middot; Page Unavailable</span>
          </div>
        </div>

        {/* Heading & Explanation */}
        <div className="space-y-3">
          <h1 className="text-3xl font-serif font-semibold text-deep tracking-tight">
            We couldn&apos;t connect you to that page
          </h1>
          <p className="text-sm text-body max-w-sm mx-auto leading-relaxed">
            The link you followed may have expired, moved, or you might not have access to this view.
          </p>
        </div>

        {/* Quick Recovery Actions */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/dashboard"
            prefetch={true}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Return to Dashboard</span>
          </Link>

          <Link
            href="/"
            prefetch={true}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#FAF6F0] border border-[#E6DDD0] text-deep text-sm font-medium"
          >
            <span>Return Home</span>
            <ArrowRight className="w-4 h-4 text-primary-600" aria-hidden="true" />
          </Link>
        </div>

        {/* Privacy Note */}
        <div className="pt-5 border-t border-[#EFE7DA] flex items-center justify-center gap-1.5 text-xs text-body">
          <ShieldCheck className="w-3.5 h-3.5 text-primary-600" aria-hidden="true" />
          <span>Alma Verified Mentorship Network</span>
        </div>
      </div>
    </div>
  );
}
