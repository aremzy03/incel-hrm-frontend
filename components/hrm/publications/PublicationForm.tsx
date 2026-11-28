"use client";

import { FieldLabel } from "@/components/hrm/forms/FieldLabel";
import { PublicationBody } from "@/components/hrm/publications/PublicationBody";
import { stitchSelectClass, stitchTextareaClass } from "@/lib/design/field-styles";
import { stitchFieldClass } from "@/lib/design/field-styles";
import {
  PUBLICATION_CATEGORIES,
  type PublicationCategory,
  type PublicationWritePayload,
} from "@/lib/types/publication";

export function emptyPublicationForm(): PublicationWritePayload {
  return {
    title: "",
    summary: "",
    body: "",
    category: "policy",
    effective_on: null,
  };
}

export function PublicationForm({
  form,
  setForm,
  idPrefix,
  titleRequired = true,
  livePreview = false,
  showBody = true,
}: {
  form: PublicationWritePayload;
  setForm: (next: PublicationWritePayload) => void;
  idPrefix: string;
  titleRequired?: boolean;
  livePreview?: boolean;
  showBody?: boolean;
}) {
  return (
    <div className="space-y-5">
      <div>
        <FieldLabel htmlFor={`${idPrefix}-title`} optional={!titleRequired}>
          Title
        </FieldLabel>
        <input
          id={`${idPrefix}-title`}
          className={stitchFieldClass}
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          maxLength={200}
          required={titleRequired}
          autoComplete="off"
        />
      </div>
      <div>
        <FieldLabel htmlFor={`${idPrefix}-summary`} optional>
          Summary
        </FieldLabel>
        <input
          id={`${idPrefix}-summary`}
          className={stitchFieldClass}
          value={form.summary}
          onChange={(event) => setForm({ ...form, summary: event.target.value })}
          maxLength={400}
          placeholder="One or two lines for the library"
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={`${idPrefix}-category`}>Category</FieldLabel>
          <select
            id={`${idPrefix}-category`}
            className={stitchSelectClass}
            value={form.category}
            onChange={(event) =>
              setForm({ ...form, category: event.target.value as PublicationCategory })
            }
          >
            {PUBLICATION_CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel htmlFor={`${idPrefix}-effective`} optional>
            In force from
          </FieldLabel>
          <input
            id={`${idPrefix}-effective`}
            type="date"
            className={stitchFieldClass}
            value={form.effective_on ?? ""}
            onChange={(event) =>
              setForm({ ...form, effective_on: event.target.value || null })
            }
          />
        </div>
      </div>
      {showBody ? (
      <div className={livePreview ? "grid items-start gap-5 xl:grid-cols-2" : undefined}>
        <div>
          <FieldLabel htmlFor={`${idPrefix}-body`}>Text</FieldLabel>
          <textarea
            id={`${idPrefix}-body`}
            className={`${stitchTextareaClass} min-h-64 caret-primary-container`}
            value={form.body}
            onChange={(event) => setForm({ ...form, body: event.target.value })}
            placeholder="Write the publication. Headings, lists, links, and tables show on the reading page."
          />
        </div>
        {livePreview ? (
          <div className="min-w-0">
            <p
              id={`${idPrefix}-preview-label`}
              className="mb-1.5 block text-label-md text-on-surface-variant"
            >
              How it will appear
            </p>
            <div
              role="region"
              aria-labelledby={`${idPrefix}-preview-label`}
              className="max-w-[70ch] rounded-xl border border-outline-variant bg-surface p-6"
            >
              <PublicationBody body={form.body} />
            </div>
          </div>
        ) : null}
      </div>
      ) : null}
    </div>
  );
}
