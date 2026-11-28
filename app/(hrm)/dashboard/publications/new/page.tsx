"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, UploadCloud } from "lucide-react";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { FieldLabel } from "@/components/hrm/forms/FieldLabel";
import { Button } from "@/components/ui/button";
import {
  PublicationForm,
  emptyPublicationForm,
} from "@/components/hrm/publications/PublicationForm";
import { useAuth } from "@/contexts/AuthContext";
import { stitchCardClass } from "@/lib/design/field-styles";
import {
  publicationErrorMessage,
  publicationUploadFileProblem,
  useCreatePublication,
  usePublishPublication,
  useUploadPublication,
} from "@/lib/api/publications";
import { hasRole } from "@/lib/rbac";
import type { PublicationWritePayload } from "@/lib/types/publication";

export default function NewPublicationPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const isHr = hasRole(user, "HR");
  const create = useCreatePublication();
  const upload = useUploadPublication();
  const publish = usePublishPublication();
  const [form, setForm] = useState<PublicationWritePayload>(emptyPublicationForm);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const pending = create.isPending || upload.isPending || publish.isPending;

  function onFileChange(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    const problem = publicationUploadFileProblem(next);
    if (problem) {
      setFile(null);
      setError(problem);
      return;
    }
    setFile(next);
  }

  async function save(thenPublish: boolean) {
    setError(null);
    if (file) {
      try {
        const created = await upload.mutateAsync({
          file,
          title: form.title,
          summary: form.summary,
          category: form.category,
          effective_on: form.effective_on,
        });
        router.push(`/dashboard/publications/${created.id}`);
      } catch (err) {
        setError(publicationErrorMessage(err, "Could not upload this file. Check it and try again."));
      }
      return;
    }
    if (!form.title.trim()) {
      setError("Add a title.");
      return;
    }
    if (thenPublish && !form.body.trim()) {
      setError("Write the publication before publishing it.");
      return;
    }
    try {
      const created = await create.mutateAsync({
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
      });
      if (thenPublish) {
        try {
          await publish.mutateAsync(created.id);
        } catch (err) {
          setSavedId(created.id);
          setError(
            `${publicationErrorMessage(err, "Could not publish this document.")} The draft was saved. Open it and publish it from there.`
          );
          return;
        }
      }
      router.push(`/dashboard/publications/${created.id}`);
    } catch (err) {
      setError(publicationErrorMessage(err, "Could not save this draft. Check the fields and try again."));
    }
  }

  if (authLoading) {
    return <p className="text-body-md text-on-surface-variant">Loading.</p>;
  }

  if (!isHr) {
    return (
      <div className="space-y-6">
        <PageHeader
          className="mb-0"
          title="New publication"
          subtitle="Only HR can write or publish company documents."
        />
        <Button
          nativeButton={false}
          render={<Link href="/dashboard/publications" />}
          variant="outline"
          className="min-h-11 rounded-xl px-6"
        >
          Back to publications
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="New publication"
        subtitle="Save a draft, or publish it when staff should read it."
      />
      <form
        className={`${stitchCardClass} space-y-6 p-6`}
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        {error ? (
          <div
            className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-body-md text-destructive"
            role="alert"
          >
            <p>{error}</p>
            {savedId ? (
              <Button
                nativeButton={false}
                render={<Link href={`/dashboard/publications/${savedId}`} />}
                variant="outline"
                className="min-h-11 rounded-xl px-6"
              >
                Open the draft
              </Button>
            ) : null}
          </div>
        ) : null}
        <div>
          <FieldLabel htmlFor="new-publication-file" optional>
            File
          </FieldLabel>
          <label
            htmlFor="new-publication-file"
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl bg-surface-container-low px-4 py-3 text-body-md text-on-surface transition hover:bg-surface-container-high"
          >
            <span className="truncate">{file ? file.name : "PDF file"}</span>
            <UploadCloud className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden />
          </label>
          <input
            id="new-publication-file"
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              event.target.value = "";
              onFileChange(next);
            }}
          />
          <p className="mt-1.5 text-body-md text-on-surface-variant">
            Up to 10 MB. A PDF is saved as a draft and opens the reading page. Leave this empty to write a short notice below.
          </p>
          {file ? (
            <button
              type="button"
              className="mt-2 text-body-md font-medium text-primary"
              onClick={() => setFile(null)}
            >
              Remove file
            </button>
          ) : null}
        </div>
        <PublicationForm
          form={form}
          setForm={setForm}
          idPrefix="new-publication"
          titleRequired={!file}
          showBody={!file}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            nativeButton={false}
            render={<Link href="/dashboard/publications" />}
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl px-6"
            disabled={pending || !!savedId}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={file ? "default" : "outline"}
            className="min-h-11 rounded-xl px-6"
            disabled={pending || !!savedId}
          >
            {(file ? upload.isPending : create.isPending) && !publish.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Save draft
          </Button>
          <Button
            type="button"
            variant={file ? "outline" : "default"}
            className="min-h-11 rounded-xl px-6"
            disabled={pending || !!savedId || !!file}
            onClick={() => void save(true)}
          >
            {publish.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Publish
          </Button>
        </div>
      </form>
      <p className="sr-only" aria-live="polite">
        {pending ? "Saving publication." : ""}
      </p>
    </div>
  );
}
