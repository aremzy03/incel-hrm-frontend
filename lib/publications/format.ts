import { publicationCategoryLabel } from "@/lib/types/publication";
import type { Publication } from "@/lib/types/publication";
import { formatIsoDate } from "@/lib/leave/settings-labels";

export function publicationWhen(item: Pick<Publication, "status" | "published_at" | "updated_at">): string {
  if (item.status === "published" && item.published_at) {
    return `Published ${formatIsoDate(item.published_at)}`;
  }
  if (item.status === "archived" && item.published_at) {
    return `Archived · last published ${formatIsoDate(item.published_at)}`;
  }
  return `Updated ${formatIsoDate(item.updated_at)}`;
}

export function publicationMeta(item: Publication): string {
  const parts = [publicationCategoryLabel(item.category), publicationWhen(item)];
  if (item.effective_on) {
    parts.push(`In force ${formatIsoDate(item.effective_on)}`);
  }
  return parts.join(" · ");
}
