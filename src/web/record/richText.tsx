"use client";

import { sendFile, uploadRefusalOf } from "@sincpro/web-framework/core/files";
import { useFramework, useFrameworkIfAny } from "@sincpro/web-framework/react/context";
import type { FieldControl } from "@sincpro/web-framework/web/record/control";
import { type RichTextImages, RichTextInput, RichTextValue } from "@sincpro/web-ui";
import { useMemo } from "react";

/**
 * A field of formatted text: web-ui's editor while it is written, the HTML cleaned of anything
 * that runs when it is read. How much the editor offers, the video hosts it embeds and whether
 * the backend cleans what it stores are the application's, said once (`FrameworkProvider
 * richText`); pictures go where the application sends files (`uploads`), filed under the record
 * they belong to (`control.about`).
 *
 *     <RecordField record={aviso} name="cuerpo" />                      // widget "html": by itself
 *     <RecordField record={aviso} name="cuerpo" as={richTextControl} /> // a field the model does not mark
 *
 * Context: `RecordField` draws it for a field whose widget is `html`
 * (Sincpro-SRL/sincpro_framework#371). Before the backend names it — or for a field it never
 * will — the screen asks for it in code, by reference: `as={richTextControl}`, never a widget
 * named in a string. Without `uploads` the editor takes no pictures; without `about` it does not
 * know whose they would be, and takes none either.
 */
export function RichTextControl({ control }: { control: FieldControl }) {
  const { richText, uploads, transport } = useFramework();
  const { about } = control;
  const html = typeof control.value === "string" ? control.value : "";
  const images = useMemo<RichTextImages | undefined>(
    () =>
      uploads === undefined || transport === undefined || about === undefined
        ? undefined
        : {
            upload: async (file) => {
              try {
                const published = await sendFile(transport, uploads, file, about, {
                  signal: new AbortController().signal,
                });
                if (published.src === undefined)
                  throw new Error(
                    "uploads.publish answered no `src`: a picture inside a rich text needs where it is seen",
                  );
                return {
                  src: published.src,
                  ...(published.alt === undefined ? {} : { alt: published.alt }),
                };
              } catch (error) {
                // web-ui shows the thrown message as the failure: the copy's words, by reason.
                throw new Error(uploadRefusalOf(error), { cause: error });
              }
            },
          },
    [uploads, about, transport],
  );
  if (control.readonly)
    return (
      <RichTextValue
        value={html}
        {...(richText.embeds === undefined ? {} : { embeds: richText.embeds })}
        {...(richText.sanitized === undefined ? {} : { sanitized: richText.sanitized })}
      />
    );
  return (
    <RichTextInput
      value={html}
      onChange={(next) => control.set(next)}
      invalid={control.invalid}
      toolbar={richText.toolbar ?? "full"}
      {...(richText.embeds === undefined ? {} : { embeds: richText.embeds })}
      {...(images === undefined ? {} : { images })}
      {...(control.standalone === true || control.unlabelled === true
        ? { "aria-label": control.label }
        : {})}
    />
  );
}

/** `RichTextControl` as a field's control, by reference: `<RecordField … as={richTextControl} />`. */
export const richTextControl = (control: FieldControl) => (
  <RichTextControl control={control} />
);

/** Formatted text read — a record's fact: the HTML cleaned of what runs, with the players of the
 *  application's video hosts (`FrameworkProvider richText`). */
export function RichTextFact({ value }: { value: unknown }) {
  const settings = useFrameworkIfAny()?.richText ?? {};
  return (
    <RichTextValue
      value={typeof value === "string" ? value : null}
      {...(settings.embeds === undefined ? {} : { embeds: settings.embeds })}
      {...(settings.sanitized === undefined ? {} : { sanitized: settings.sanitized })}
    />
  );
}
