import { currentUser } from "@/lib/auth-security";

export async function authorize(request: Request, input: {
  roles?: string[];
  institutionId?: string;
  ownerId?: string;
  relationshipUserIds?: string[];
}) {
  const context = await currentUser(request);
  if (!context) return { allowed: false, status: 401 as const };
  const rawUser = context.user as unknown as {
    _id: unknown;
    role?: string;
    institutionId?: string;
    toObject?: () => Record<string, unknown>;
  };
  const plainUser =
    typeof rawUser.toObject === "function"
      ? rawUser.toObject()
      : ({ ...rawUser } as Record<string, unknown>);
  delete plainUser.password;
  delete plainUser.twoFactorSecret;

  if (plainUser.terminationStatus === "pending_termination") {
    return { allowed: false, status: 403 as const };
  }

  const role = String(plainUser.role || rawUser.role || "student");
  const normalizedRole = role.toLowerCase();
  if (input.roles && !input.roles.map((r) => r.toLowerCase()).includes(normalizedRole)) {
    return { allowed: false, status: 403 as const };
  }
  const userInstitutionId = (plainUser.institutionId ?? rawUser.institutionId) as string | undefined;
  if (
    input.institutionId &&
    input.institutionId !== userInstitutionId &&
    !["administrator", "admin"].includes(normalizedRole)
  ) {
    return { allowed: false, status: 403 as const };
  }
  const userId = String(plainUser._id ?? rawUser._id);
  if (input.ownerId && input.ownerId !== userId) return { allowed: false, status: 403 as const };
  if (input.relationshipUserIds && !input.relationshipUserIds.includes(userId)) {
    return { allowed: false, status: 403 as const };
  }
  return { allowed: true, user: { ...plainUser, _id: userId, role, institutionId: userInstitutionId }, role };
}
