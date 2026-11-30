export type PublicationCategory = "policy" | "handbook" | "circular" | "notice";

export type PublicationStatus = "draft" | "published" | "archived";

export interface Publication {
  id: string;
  title: string;
  slug: string;
  summary: string;
  body: string;
  category: PublicationCategory;
  status: PublicationStatus;
  effective_on: string | null;
  published_at: string | null;
  published_by_name: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  has_original: boolean;
  original_filename: string;
}

export interface PublicationWritePayload {
  title: string;
  summary: string;
  body: string;
  category: PublicationCategory;
  effective_on: string | null;
}

export const PUBLICATION_CATEGORIES: { value: PublicationCategory; label: string }[] = [
  { value: "policy", label: "Policy" },
  { value: "handbook", label: "Handbook" },
  { value: "circular", label: "Circular" },
  { value: "notice", label: "Notice" },
];

export function publicationCategoryLabel(category: PublicationCategory): string {
  return PUBLICATION_CATEGORIES.find((item) => item.value === category)?.label ?? category;
}

export function publicationStatusLabel(status: PublicationStatus): string {
  if (status === "published") return "Published";
  if (status === "archived") return "Archived";
  return "Draft";
}
