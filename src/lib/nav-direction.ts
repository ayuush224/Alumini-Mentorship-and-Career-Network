export type NavTransitionType = "nav-forward" | "nav-back";

const ROUTE_RANK: Array<[string, number]> = [
  // Marketing & Auth
  ["/", 0],
  ["/features", 1],
  ["/how-it-works", 2],
  ["/community", 3],
  ["/login", 4],
  ["/register", 5],

  // Student workspace
  ["/student/dashboard", 10],
  ["/student/mentorship", 11],
  ["/student/analytics", 12],
  ["/student/mentors", 13],
  ["/student/jobs", 14],
  ["/student/profile", 15],

  // Mentor workspace
  ["/mentor/dashboard", 20],
  ["/mentor/mentees", 21],
  ["/mentor/requests", 22],
  ["/mentor/sessions", 23],
  ["/mentor/jobs", 24],
  ["/mentor/chat", 25],
  ["/mentor/profile", 26],

  // Officer workspace
  ["/officer", 30],
  ["/officer/verifications", 31],
  ["/officer/momentum", 32],
  ["/officer/capacity", 33],
  ["/officer/governance", 34],
  ["/officer/reports", 35],
  ["/officer/support", 36],
  ["/officer/profile", 37],

  // Admin workspace
  ["/admin", 40],
  ["/admin/officers", 41],
  ["/admin/support", 42],
  ["/admin/health", 43],
  ["/admin/logs", 44],
  ["/admin/security", 45],
];

function getRouteRank(path: string): number {
  const normalized = path.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  const exact = ROUTE_RANK.find(([route]) => route === normalized);
  if (exact) return exact[1];

  const prefix = [...ROUTE_RANK]
    .sort((a, b) => b[0].length - a[0].length)
    .find(([route]) => route !== "/" && normalized.startsWith(`${route}/`));

  if (prefix) return prefix[1] + 0.5;
  return 99;
}

/**
 * Determines 3D directional transition type between two internal routes.
 */
export function getNavTransitionTypes(
  currentPathname: string,
  targetHref: string
): [NavTransitionType] {
  const currentRank = getRouteRank(currentPathname);
  const targetRank = getRouteRank(targetHref);
  if (targetRank < currentRank) {
    return ["nav-back"];
  }
  return ["nav-forward"];
}
