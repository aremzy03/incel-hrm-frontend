"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { StatusBadge } from "@/components/hrm/ui/StatusBadge";
import { Button } from "@/components/ui/button";
import { PublicationBody } from "@/components/hrm/publications/PublicationBody";
import { PublicationPdf } from "@/components/hrm/publications/PublicationPdf";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api-client";
import {
  downloadPublicationOriginal,
  publicationErrorMessage,
  useArchivePublication,
  usePublication,
  usePublishPublication,
} from "@/lib/api/publications";
import { stitchCardClass } from "@/lib/design/field-styles";
import { hasRole } from "@/lib/rbac";
import { publicationMeta } from "@/lib/publications/format";
import { publicationStatusLabel } from "@/lib/types/publication";

export default function PublicationReaderPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user, isLoading: authLoading } = useAuth();
  const isHr = hasRole(user, "HR");
  const publication = usePublication(id);
  const publish = usePublishPublication();
  const archive = useArchivePublication();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const item = publication.data;
  const missing =
    publication.error instanceof ApiError && publication.error.status === 404;

  async function onPublish() {
    setError(null);
    try {
      await publish.mutateAsync(id);
    } catch (err) {
      setError(publicationErrorMessage(err, "Could not publish this document. Try again."));
    }
  }

  async function onDownload() {
    if (!item) return;
    setError(null);
    setDownloading(true);
    try {
      await downloadPublicationOriginal(item.id, item.original_filename || "publication");
    } catch (err) {
      setError(publicationErrorMessage(err, "Could not download the original file."));
    } finally {
      setDownloading(false);
    }
  }

  async function onArchive() {
    setError(null);
    try {
      await archive.mutateAsync(id);
      setConfirmArchive(false);
    } catch (err) {
      setError(publicationErrorMessage(err, "Could not archive this document. Try again."));
    }
  }

  if (publication.isLoading || authLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <p className="sr-only">Loading publication.</p>
        <div className="h-8 w-2/5 animate-pulse rounded-md bg-surface-container" />
        <div className="h-4 w-1/3 animate-pulse rounded-md bg-surface-container-low" />
        <div className={`${stitchCardClass} space-y-3 p-6`}>
          <div className="h-4 w-full animate-pulse rounded-md bg-surface-container-low" />
          <div className="h-4 w-11/12 animate-pulse rounded-md bg-surface-container-low" />
          <div className="h-4 w-4/5 animate-pulse rounded-md bg-surface-container-low" />
        </div>
      </div>
    );
  }

  if (missing || !item) {
    return (
      <div className="space-y-6">
        <PageHeader
          className="mb-0"
          title="Publication unavailable"
          subtitle={
            publication.isError && !missing
              ? "Could not load this publication."
              : "It is not published, or it does not exist."
          }
        />
        <div className="flex flex-wrap gap-2">
          {publication.isError && !missing ? (
            <Button
              type="button"
              className="min-h-11 rounded-xl px-6"
              onClick={() => publication.refetch()}
            >
              Try again
            </Button>
          ) : null}
          <Button
            nativeButton={false}
            render={<Link href="/dashboard/publications" />}
            variant="outline"
            className="min-h-11 rounded-xl px-6"
          >
            All publications
          </Button>
        </div>
      </div>
    );
  }

  const pending = publish.isPending || archive.isPending;
  const showsPdf =
    item.has_original && (item.original_filename || "").toLowerCase().endsWith(".pdf");

  return (
    <article
      className={`mx-auto w-full space-y-6 selection:bg-primary-container/20 selection:text-on-surface ${
        showsPdf ? "max-w-none" : "max-w-[70ch]"
      }`}
    >
      <header className="space-y-3">
        <h1 className="text-headline-md font-bold leading-tight text-balance text-on-surface">
          {item.title}
        </h1>
        <p className="text-body-md text-on-surface-variant">{publicationMeta(item)}</p>
        <div className="flex flex-wrap items-center gap-2">
            <Button
              nativeButton={false}
              render={<Link href="/dashboard/publications" />}
              variant="outline"
              className="min-h-11 rounded-xl px-6"
            >
              All publications
            </Button>
            {isHr ? <StatusBadge status={publicationStatusLabel(item.status)} /> : null}
            {isHr ? (
              <Button
                nativeButton={false}
                render={<Link href={`/dashboard/publications/${item.id}/edit`} />}
                variant="outline"
                className="min-h-11 rounded-xl px-6"
              >
                Edit
              </Button>
            ) : null}
            {isHr && item.status !== "published" ? (
              <Button
                type="button"
                className="min-h-11 rounded-xl px-6"
                disabled={pending}
                onClick={() => void onPublish()}
              >
                {publish.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {item.status === "archived" ? "Publish again" : "Publish"}
              </Button>
            ) : null}
            {isHr && item.status !== "archived" && !confirmArchive ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-xl px-6"
                disabled={pending}
                onClick={() => setConfirmArchive(true)}
              >
                Archive
              </Button>
            ) : null}
            {item.has_original ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-xl px-6"
                disabled={downloading}
                aria-label={
                  item.original_filename
                    ? `Download ${item.original_filename}`
                    : "Download original file"
                }
                onClick={() => void onDownload()}
              >
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Download
              </Button>
            ) : null}
        </div>
      </header>

      {error ? (
        <p
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-body-md text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {confirmArchive ? (
        <div className={`${stitchCardClass} space-y-3 px-5 py-4`}>
          <p className="text-body-md text-on-surface">
            Archive this publication? Staff will no longer see it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 rounded-xl px-6"
              disabled={pending}
              onClick={() => setConfirmArchive(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 rounded-xl px-6"
              disabled={pending}
              onClick={() => void onArchive()}
            >
              {archive.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Archive
            </Button>
          </div>
        </div>
      ) : null}

      {showsPdf ? (
        <PublicationPdf
          publicationId={item.id}
          footer={
            isHr && item.published_by_name ? (
              <p className="text-label-md text-on-surface-variant">
                Published by {item.published_by_name}
              </p>
            ) : null
          }
        />
      ) : (
        <div className={`${stitchCardClass} p-6 sm:p-8`}>
          <PublicationBody body={item.body} />
          {isHr && item.published_by_name ? (
            <p className="mt-8 text-label-md text-on-surface-variant">
              Published by {item.published_by_name}
            </p>
          ) : null}
        </div>
      )}
    </article>
  );
}
