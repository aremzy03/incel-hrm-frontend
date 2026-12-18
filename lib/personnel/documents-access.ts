import { hasRole } from "@/lib/rbac";
import type { User } from "@/lib/types/auth";

/**
 * Controls on another employee's qualifications, certifications, biodata, and other files.
 * The signed-in profile page always passes "edit" for the owner's own record.
 */
export type PersonnelDocumentsAccess = "edit" | "view" | "hidden";

export function personnelDocumentsAccessForViewer(
  viewer: User | null
): PersonnelDocumentsAccess {
  if (!viewer) return "hidden";
  if (hasRole(viewer, "HR")) return "edit";
  if (hasRole(viewer, "EXECUTIVE_DIRECTOR", "MANAGING_DIRECTOR")) return "view";
  return "hidden";
}
