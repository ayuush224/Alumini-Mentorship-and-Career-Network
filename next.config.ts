import type { NextConfig } from "next";

const DEFAULT_PRODUCTION_HOST = "alumini-mentorship-and-career-network.onrender.com";

function getServerActionAllowedOrigins(): string[] {
  const hosts = new Set<string>([DEFAULT_PRODUCTION_HOST]);
  const candidates = [
    process.env.PRODUCTION_APP_URL,
    process.env.BETTER_AUTH_URL,
    ...(process.env.AUTH_TRUSTED_ORIGINS || "").split(","),
  ];

  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      hosts.add(new URL(trimmed).host.toLowerCase());
    } catch {
      const normalized = trimmed.replace(/^https?:\/\//i, "").split("/")[0]?.toLowerCase();
      if (normalized) hosts.add(normalized);
    }
  }

  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb",
      allowedOrigins: getServerActionAllowedOrigins(),
    },
    optimizePackageImports: ["lucide-react", "recharts"],
    staleTimes: {
      dynamic: 180, // 3 minutes for dynamic routes (instant 0ms client re-visits)
      static: 300,  // 5 minutes for static routes
    },
  },
  async redirects() {
    return [
      {
        source: "/mentors",
        destination: "/student/mentors",
        permanent: true,
      },
      {
        source: "/mentorship",
        destination: "/student/mentorship",
        permanent: true,
      },
      {
        source: "/analytics",
        destination: "/student/analytics",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
