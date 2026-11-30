"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { PublicationForm } from "@/components/hrm/publications/PublicationForm";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api-client";
import {
  publicationErrorMessage,
  usePublication,
  usePublishPublication,
  useUpdatePublication,
} from "@/lib/api/publications";
import { stitchCardClass } from "@/lib/design/field-styles";
import { hasRole } from "@/lib/rbac";
import type { PublicationWritePayload } from "@/lib/types/publication";

export default function EditPublicationPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const isHr = hasRole(user, "HR");
  const publication = usePublication(id);
  const update = useUpdatePublication(id);
  const publish = usePublishPublication();
  const [form, setForm] = useState<PublicationWritePayload | null>(null);
  const [seededId, setSeededId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const item = publication.data;
  const pending = update.isPending || publish.isPending;

  if (item && seededId !== item.id) {
    setSeededId(item.id);
    setForm({
      title: item.title,
      summary: item.summary,
      body: item.body,
      category: item.category,
      effective_on: item.effective_on,
    });
  }

  async function save(thenPublish: boolean) {
    if (!form) return;
    setError(null);
    if (!form.title.trim()) {
      setError("Add a title.");
      return;
    }
    const pdfUpload = (item?.original_filename || "").toLowerCase().endsWith(".pdf");
    if (thenPublish && !form.body.trim() && !pdfUpload) {
      setError("Write the publication before publishing it.");
      return;
    }
    try {
      await update.mutateAsync({
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
      });
      if (thenPublish) {
        await publish.mutateAsync(id);
      }
      router.push(`/dashboard/publications/${id}`);
    } catch (err) {
      setError(publicationErrorMessage(err, "Could not save this publication. Check the fields and try again."));
    }
  }

  if (authLoading || publication.isLoading || (item && !form)) {
    return <p className="text-body-md text-on-surface-variant">Loading publication.</p>;
  }

  if (!isHr) {
    return (
      <div className="space-y-6">
        <PageHeader
          className="mb-0"
          title="Edit publication"
          subtitle="Only HR can write or publish company documents."
        />
        <Button
          nativeButton={false}
          render={<Link href={`/dashboard/publications/${id}`} />}
          variant="outline"
          className="min-h-11 rounded-xl px-6"
        >
          Back to publication
        </Button>
      </div>
    );
  }

  const missing = publication.error instanceof ApiError && publication.error.status === 404;
  if (!item || !form) {
    return (
      <div className="space-y-6">
        <PageHeader
          className="mb-0"
          title="Publication unavailable"
          subtitle={missing ? "This publication does not exist." : "Could not load this publication."}
        />
        <Button
          nativeButton={false}
          render={<Link href="/dashboard/publications" />}
          variant="outline"
          className="min-h-11 rounded-xl px-6"
        >
          All publications
        </Button>
      </div>
    );
  }

  const live = item.status === "published";
  const showsPdf =
    item.has_original && (item.original_filename || "").toLowerCase().endsWith(".pdf");

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Edit publication"
        subtitle={
          showsPdf
            ? "Saving updates the title and summary. The PDF stays as uploaded."
            : live
              ? "Saving updates the text staff already see."
              : "Save the draft, or publish it when staff should read it."
        }
      />
      <form
        className={`${stitchCardClass} space-y-6 p-6`}
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        {error ? (
          <p
            className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-body-md text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        <PublicationForm
          form={form}
          setForm={setForm}
          idPrefix="edit-publication"
          livePreview={!showsPdf}
          showBody={!showsPdf}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            nativeButton={false}
            render={<Link href={`/dashboard/publications/${id}`} />}
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl px-6"
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" variant={live ? "default" : "outline"} className="min-h-11 rounded-xl px-6" disabled={pending}>
            {update.isPending && !publish.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            {live ? "Save changes" : "Save draft"}
          </Button>
          {!live ? (
            <Button
              type="button"
              className="min-h-11 rounded-xl px-6"
              disabled={pending}
              onClick={() => void save(true)}
            >
              {publish.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {item.status === "archived" ? "Publish again" : "Publish"}
            </Button>
          ) : null}
        </div>
      </form>
      <p className="sr-only" aria-live="polite">
        {pending ? "Saving publication." : ""}
      </p>
    </div>
  );
}
