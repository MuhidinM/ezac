"use client";

import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { Archive, Send } from "lucide-react";

import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { FormField } from "@/components/dashboard/form-field";
import { useBreadcrumbLabel } from "@/components/dashboard/dashboard-header";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { RequireRole } from "@/components/dashboard/require-role";
import { AMHARIC_HINT, AMHARIC_INPUT, AMHARIC_TITLE } from "@/components/zakat/content/amharic";
import { TRANSLATIONS_HINT, TRANSLATIONS_TITLE, type TranslationField, TranslationFields } from "@/components/zakat/content/translation-fields";
import {
  firstTranslationErrorLang,
  STORY_TRANSLATION_FIELDS,
  translationsPayload,
  translationsToForm,
  type TranslationLang,
  type TranslationsForm,
} from "@/components/zakat/content/translations";
import type { StoryAdmin } from "@/components/zakat/content/types";
import { VersionConflictAlert } from "@/components/zakat/content/version-conflict-alert";
import { coverAltTextChange } from "@/components/zakat/content/cause-rules";
import { ImageUpload, type MediaRef } from "@/components/zakat/image-upload";
import { staffRef } from "@/components/zakat/staff-ref";
import { StoryStatusBadge } from "@/components/zakat/story-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { idempotencyHeader, keepIdempotencyKey, newIdempotencyKey } from "@/lib/api/idempotency";
import { ApiError, errorMessage, fieldErrorMap, isVersionConflict } from "@/lib/api/errors";
import { useResource } from "@/lib/api/use-resource";
import { formatDateTime } from "@/lib/beneficiary/format";
import { CONTENT_CATEGORIES } from "@/lib/zakat/content";

const API = "/bff/zakat-admin/impact/stories";

type StoryTranslationField = (typeof STORY_TRANSLATION_FIELDS)[number];

/** The translated inputs, with the English fields' limits. */
const STORY_TRANSLATION_INPUTS: TranslationField<StoryTranslationField>[] = [
  { key: "title", label: "Title", maxLength: 200 },
  { key: "summary", label: "Summary", maxLength: 500, rows: 2 },
  { key: "body", label: "Full story", maxLength: 20000, rows: 10 },
];

type Form = {
  title: string;
  summary: string;
  body: string;
  titleAm: string;
  summaryAm: string;
  bodyAm: string;
  translations: TranslationsForm<StoryTranslationField>;
  category: string;
  regionCode: string;
  image: MediaRef[];
  imageAltText: string;
  consentConfirmed: boolean;
  consentNote: string;
};

const EMPTY: Form = {
  title: "",
  summary: "",
  body: "",
  titleAm: "",
  summaryAm: "",
  bodyAm: "",
  translations: translationsToForm(undefined, STORY_TRANSLATION_FIELDS),
  category: "",
  regionCode: "",
  image: [],
  imageAltText: "",
  consentConfirmed: false,
  consentNote: "",
};

function toForm(story: StoryAdmin): Form {
  return {
    title: story.title,
    summary: story.summary,
    body: story.body,
    titleAm: story.titleAm ?? "",
    summaryAm: story.summaryAm ?? "",
    bodyAm: story.bodyAm ?? "",
    translations: translationsToForm(story.translations, STORY_TRANSLATION_FIELDS),
    category: story.category,
    regionCode: story.regionCode ?? "",
    // The admin URL also works for a draft's image.
    image: story.imageMediaId != null ? [{ id: String(story.imageMediaId), url: story.adminImageUrl ?? story.imageUrl }] : [],
    imageAltText: story.imageAltText ?? "",
    consentConfirmed: story.consentConfirmed,
    consentNote: story.consentNote ?? "",
  };
}

/** PUT replaces the story, so every field is sent; an edit sends the loaded `version`. */
function toBody(form: Form, initial: Form, version?: number) {
  const translations = translationsPayload(form.translations, initial.translations, STORY_TRANSLATION_FIELDS);
  const id = form.image[0]?.id;
  return {
    title: form.title.trim(),
    summary: form.summary.trim(),
    body: form.body.trim(),
    titleAm: form.titleAm.trim() || null,
    summaryAm: form.summaryAm.trim() || null,
    bodyAm: form.bodyAm.trim() || null,
    // Left out when unchanged, so the stored texts stay.
    ...(translations ? { translations } : {}),
    category: form.category,
    regionCode: form.regionCode || null,
    imageMediaId: id ? (/^\d+$/.test(id) ? Number(id) : id) : null,
    consentConfirmed: form.consentConfirmed,
    consentNote: form.consentNote.trim() || null,
    ...(version != null ? { version } : {}),
  };
}

export default function StoryEditorPage() {
  return (
    <RequireRole audience={["admin"]}>
      <StoryEditor />
    </RequireRole>
  );
}

function StoryEditor() {
  const params = useParams<{ id: string }>();
  const isNew = params.id === "new";
  // GET /admin/impact/stories/{id} (B10). Before that release it answers 404,
  // so a 404 falls back to finding the story in the list (also "not found" for real).
  const single = useResource<StoryAdmin>(isNew ? null : `${API}/${encodeURIComponent(params.id)}`);
  const useList = single.error?.status === 404;
  const list = useResource<StoryAdmin[]>(useList ? API : null);
  const [notice, setNotice] = useState<string | null>(null);
  const story = useList ? list.data?.find((item) => item.id === params.id) : single.data;
  useBreadcrumbLabel(isNew ? "New story" : story?.title);
  const error = useList ? list.error : single.error;
  const reload = () => (useList ? list.reload() : single.reload());

  if (isNew) return <StoryForm initial={EMPTY} notice={null} onNotice={setNotice} />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  if (useList ? !list.data : !single.data) return <p className="text-sm text-black/60">Loading…</p>;
  if (!story) return <InlineAlert>Story not found.</InlineAlert>;
  return (
    <StoryForm
      key={`${story.id}-${story.version}-${story.updatedAt}-${story.status}`}
      story={story}
      initial={toForm(story)}
      notice={notice}
      onNotice={setNotice}
      onChanged={() => reload()}
    />
  );
}

function StoryForm({
  story,
  initial,
  notice,
  onNotice,
  onChanged,
}: {
  story?: StoryAdmin;
  initial: Form;
  notice: string | null;
  onNotice: (notice: string | null) => void;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const createKey = useRef(newIdempotencyKey());
  const regions = useResource<{ code: string; name: string }[]>("/bff/zakat-admin/impact/regions");
  const [form, setForm] = useState<Form>(initial);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [action, setAction] = useState<"publish" | "archive" | null>(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const [translationLang, setTranslationLang] = useState<TranslationLang>("om");
  const setTranslation = (lang: TranslationLang, field: StoryTranslationField, text: string) =>
    setForm((prev) => ({
      ...prev,
      translations: { ...prev.translations, [lang]: { ...prev.translations[lang], [field]: text } },
    }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConflict(false);
    setFieldErrors({});
    onNotice(null);
    if (story?.status === "PUBLISHED" && !form.consentConfirmed) {
      setError("A published story needs the beneficiary's consent. If they withdrew it, take the story down first, then save.");
      return;
    }
    setIsSaving(true);
    try {
      // Alt text belongs to the image (PATCH /admin/media/{id}), so it is saved on the image first, as for causes.
      const altChange = coverAltTextChange(
        { id: form.image[0]?.id ?? "", altText: form.imageAltText },
        { id: initial.image[0]?.id ?? null, altText: initial.imageAltText },
      );
      if (altChange) {
        await apiClient(`/bff/zakat-admin/media/${encodeURIComponent(altChange.mediaId)}`, {
          method: "PATCH",
          body: JSON.stringify({ altText: altChange.altText }),
        });
      }
      const saved = await apiClient<StoryAdmin>(story ? `${API}/${encodeURIComponent(story.id)}` : API, {
        method: story ? "PUT" : "POST",
        body: JSON.stringify(toBody(form, initial, story?.version)),
        // A retry after a timeout must not create the story twice (B8).
        headers: story ? undefined : idempotencyHeader(createKey.current),
      });
      createKey.current = newIdempotencyKey();
      if (!story) {
        router.replace(`/dashboard/zakat/stories/${encodeURIComponent(saved.id)}`);
        return;
      }
      onNotice("Changes saved.");
      onChanged?.();
    } catch (saveError) {
      if (!keepIdempotencyKey(saveError)) createKey.current = newIdempotencyKey();
      if (isVersionConflict(saveError)) {
        setConflict(true);
        return;
      }
      setError(errorMessage(saveError, "Couldn't save the story"));
      if (saveError instanceof ApiError) {
        const errors = fieldErrorMap(saveError.errors);
        setFieldErrors(errors);
        const errorLang = firstTranslationErrorLang(errors);
        if (errorLang) setTranslationLang(errorLang);
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <PageHeader
        back={{ href: "/dashboard/zakat/stories", label: "Impact stories" }}
        title={story ? story.title : "New story"}
        description={
          story ? (
            <>
              Created {formatDateTime(story.createdAt)}
              {story.createdBy || story.createdByName ? <> by {staffRef(story.createdBy, story.createdByName)}</> : null}
            </>
          ) : (
            "Saved as a draft. Publish it once the beneficiary has agreed to it being shared."
          )
        }
        meta={story ? <StoryStatusBadge status={story.status} /> : undefined}
        actions={
          story ? (
            story.status === "PUBLISHED" ? (
              <Button variant="outline" onClick={() => setAction("archive")}>
                <Archive />
                Take down
              </Button>
            ) : (
              <Button onClick={() => setAction("publish")} disabled={dirty || !story.consentConfirmed}>
                <Send />
                {story.status === "ARCHIVED" ? "Publish again" : "Publish"}
              </Button>
            )
          ) : null
        }
      />

      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {story && story.status !== "PUBLISHED" && !story.consentConfirmed ? (
        <InlineAlert tone="warning">Publishing needs the beneficiary&apos;s consent. Confirm it below and save first.</InlineAlert>
      ) : dirty && story && story.status !== "PUBLISHED" ? (
        <InlineAlert tone="info">Save your changes before publishing.</InlineAlert>
      ) : null}

      <form method="post" onSubmit={onSubmit} className="space-y-6">
        {conflict && onChanged ? <VersionConflictAlert onReload={onChanged} /> : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}

        <Panel title="Story">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Title" htmlFor="title" required error={fieldErrors.title} className="sm:col-span-2">
              <Input id="title" maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} required />
            </FormField>
            <FormField
              label="Summary"
              htmlFor="summary"
              required
              hint={`Shown in the list (${form.summary.length}/500)`}
              error={fieldErrors.summary}
              className="sm:col-span-2"
            >
              <Textarea id="summary" rows={2} maxLength={500} value={form.summary} onChange={(e) => set("summary", e.target.value)} required />
            </FormField>
            <FormField
              label="Full story"
              htmlFor="body"
              required
              hint="Plain text; line breaks are kept. Never include a beneficiary's id or full name without their consent."
              error={fieldErrors.body}
              className="sm:col-span-2"
            >
              <Textarea id="body" rows={10} maxLength={20000} value={form.body} onChange={(e) => set("body", e.target.value)} required />
            </FormField>
            <FormField label="Category" htmlFor="category" required error={fieldErrors.category}>
              <NativeSelect id="category" value={form.category} onChange={(e) => set("category", e.target.value)} required>
                <option value="">Select</option>
                {CONTENT_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Region" htmlFor="regionCode" error={fieldErrors.regionCode}>
              <NativeSelect id="regionCode" value={form.regionCode} onChange={(e) => set("regionCode", e.target.value)}>
                <option value="">Not specified</option>
                {(regions.data ?? []).map((region) => (
                  <option key={region.code} value={region.code}>
                    {region.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Image" htmlFor="image" hint="JPEG, PNG or WebP, up to 5 MB" error={fieldErrors.imageMediaId} className="sm:col-span-2">
              <ImageUpload id="image" value={form.image} onChange={(value) => set("image", value)} />
            </FormField>
            <FormField
              label="Image description"
              htmlFor="imageAltText"
              hint={
                form.image.length
                  ? `What the photo shows, read out by screen readers (${form.imageAltText.length}/250)`
                  : "Add an image first."
              }
              error={fieldErrors.altText ?? fieldErrors.imageAltText}
              className="sm:col-span-2"
            >
              <Input
                id="imageAltText"
                maxLength={250}
                value={form.imageAltText}
                disabled={form.image.length === 0}
                onChange={(e) => set("imageAltText", e.target.value)}
              />
            </FormField>
          </div>
        </Panel>

        <Panel title={AMHARIC_TITLE} description={AMHARIC_HINT}>
          <div className="grid gap-4">
            <FormField label="Title in Amharic" htmlFor="titleAm" error={fieldErrors.titleAm}>
              <Input id="titleAm" {...AMHARIC_INPUT} maxLength={200} value={form.titleAm} onChange={(e) => set("titleAm", e.target.value)} />
            </FormField>
            <FormField label="Summary in Amharic" htmlFor="summaryAm" error={fieldErrors.summaryAm}>
              <Textarea id="summaryAm" {...AMHARIC_INPUT} rows={2} maxLength={500} value={form.summaryAm} onChange={(e) => set("summaryAm", e.target.value)} />
            </FormField>
            <FormField label="Full story in Amharic" htmlFor="bodyAm" error={fieldErrors.bodyAm}>
              <Textarea id="bodyAm" {...AMHARIC_INPUT} rows={10} maxLength={20000} value={form.bodyAm} onChange={(e) => set("bodyAm", e.target.value)} />
            </FormField>
          </div>
        </Panel>

        <Panel title={TRANSLATIONS_TITLE} description={TRANSLATIONS_HINT}>
          <TranslationFields
            idPrefix="story-tr"
            fields={STORY_TRANSLATION_INPUTS}
            value={form.translations}
            lang={translationLang}
            onLangChange={setTranslationLang}
            onChange={setTranslation}
            errors={fieldErrors}
          />
        </Panel>

        <Panel title="Consent">
          <div className="space-y-4">
            <label className="flex items-start gap-2 text-sm text-navy">
              <input
                type="checkbox"
                checked={form.consentConfirmed}
                onChange={(e) => set("consentConfirmed", e.target.checked)}
                className="mt-0.5 size-4 accent-brand"
              />
              <span>
                The beneficiary agreed to this story being shared
                <span className="block text-xs text-black/60">Required to publish. A published story can&apos;t be saved without it.</span>
              </span>
            </label>
            <FormField label="How consent was given" htmlFor="consentNote" hint="e.g. signed form kept at the branch" error={fieldErrors.consentNote}>
              <Textarea id="consentNote" rows={2} maxLength={500} value={form.consentNote} onChange={(e) => set("consentNote", e.target.value)} />
            </FormField>
          </div>
        </Panel>

        <div className="flex justify-end gap-2">
          {dirty && story ? (
            <Button type="button" variant="outline" onClick={() => setForm(initial)}>
              Discard changes
            </Button>
          ) : null}
          <Button type="submit" disabled={isSaving || (story ? !dirty : false)}>
            {isSaving ? "Saving…" : story ? "Save changes" : "Create draft"}
          </Button>
        </div>
      </form>

      {story ? (
        <ConfirmDialog
          open={action !== null}
          onOpenChange={(open) => !open && setAction(null)}
          title={action === "archive" ? "Take this story down?" : "Publish this story?"}
          description={
            action === "archive"
              ? "It's removed from the app and the public site straight away. You can publish it again later."
              : "It appears in the app and on the public site straight away."
          }
          confirmLabel={action === "archive" ? "Take down" : "Publish"}
          destructive={action === "archive"}
          onConfirm={async () => {
            await apiClient(`${API}/${encodeURIComponent(story.id)}/${action}`, { method: "POST" });
            onNotice(action === "archive" ? "Story taken down." : "Story published.");
            onChanged?.();
          }}
        />
      ) : null}
    </section>
  );
}
