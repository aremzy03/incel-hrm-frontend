"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { StatusBadge } from "@/components/hrm/ui/StatusBadge";
import { FieldLabel } from "@/components/hrm/forms/FieldLabel";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { stitchCardClass, stitchFieldClass, stitchSelectClass } from "@/lib/design/field-styles";
import { usePublications } from "@/lib/api/publications";
import { hasRole } from "@/lib/rbac";
import { publicationMeta } from "@/lib/publications/format";
import { publicationStatusLabel } from "@/lib/types/publication";
import { cn } from "@/lib/utils";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
  { value: "archived", label: "Archived" },
];

export default function PublicationsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isHr = hasRole(user, "HR");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const publications = usePublications(
    isHr && statusFilter ? statusFilter : undefined,
    !authLoading
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = publications.data ?? [];
    if (!needle) return rows;
    return rows.filter((item) =>
      `${item.title} ${item.summary}`.toLowerCase().includes(needle)
    );
  }, [publications.data, query]);

  const libraryEmpty = (publications.data?.length ?? 0) === 0;
  const emptyMessage = query.trim()
    ? "No publications match this search."
    : isHr && statusFilter === "draft"
      ? "No drafts. This filter hides published and archived documents."
      : isHr && statusFilter === "archived"
        ? "No archived publications. This filter hides drafts and published documents."
        : isHr && statusFilter === "published"
          ? "Nothing is published yet."
          : libraryEmpty
            ? isHr
              ? "Nothing here yet. Write a draft, then publish it when staff should read it."
              : "No publications yet. Company policies, handbooks, and notices appear here when HR publishes them."
            : "No publications match this search.";

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Publications"
        subtitle="Company policies, handbooks, and notices."
        action={
          isHr ? (
            <Button
              nativeButton={false}
              render={<Link href="/dashboard/publications/new" />}
              className="min-h-11 rounded-xl px-6"
            >
              <Plus className="h-4 w-4" aria-hidden />
              New publication
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <FieldLabel htmlFor="publication-find">Find a publication</FieldLabel>
          <input
            id="publication-find"
            className={stitchFieldClass}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Title or summary"
          />
        </div>
        {isHr ? (
          <div className="sm:w-48">
            <FieldLabel htmlFor="publication-status">Status</FieldLabel>
            <select
              id="publication-status"
              className={stitchSelectClass}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              {STATUS_FILTERS.map((item) => (
                <option key={item.value || "all"} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {publications.isError ? (
        <div className={cn(stitchCardClass, "space-y-3 px-5 py-6")} role="alert">
          <p className="text-body-md text-on-surface">Could not load publications.</p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl px-6"
            onClick={() => publications.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : publications.isLoading || authLoading ? (
        <div className={stitchCardClass} aria-busy="true" aria-live="polite">
          <p className="sr-only">Loading publications.</p>
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="space-y-2 border-t border-outline-variant px-5 py-4 first:border-t-0"
            >
              <div className="h-5 w-2/5 animate-pulse rounded-md bg-surface-container" />
              <div className="h-4 w-4/5 animate-pulse rounded-md bg-surface-container-low" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className={cn(stitchCardClass, "px-5 py-8")}>
          <p className="max-w-[60ch] text-body-md text-on-surface-variant">{emptyMessage}</p>
        </div>
      ) : (
        <div className={stitchCardClass}>
          <p className="sr-only" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "publication" : "publications"}.
          </p>
          <ul>
            {filtered.map((item) => (
              <li key={item.id} className="border-t border-outline-variant first:border-t-0">
                <Link
                  href={`/dashboard/publications/${item.id}`}
                  className="block px-5 py-4 transition-colors duration-200 ease-out hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-container"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-title-sm text-on-surface">{item.title}</span>
                    {isHr ? <StatusBadge status={publicationStatusLabel(item.status)} /> : null}
                  </span>
                  {item.summary ? (
                    <span className="mt-1 block text-body-md text-on-surface-variant">
                      {item.summary}
                    </span>
                  ) : null}
                  <span className="mt-2 block text-label-md text-on-surface-variant">
                    {publicationMeta(item)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
