import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import {
  attachmentOf,
  defaultFields,
  holdsFile,
  holdsRichText,
  installFrameworkCopy,
  renditionUrl,
  richTextPlainOf,
  SPANISH_FRAMEWORK_COPY,
  storedFileOf,
  storedFilesOf,
  textOf,
} from "@sincpro/web-framework";
import { filesOver } from "@sincpro/web-framework/core/files";
import { test } from "vitest";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);

/**
 * Context: a file a record holds, as sincpro_framework answers its `StoredFile` — drawn by its
 * widget (`file`, `image`) as ONE value: its name, never its storage key nor its JSON; its
 * `thumb` rendition as the thumbnail a list loads.
 */

const archivoMeta = defineMeta({
  aggregate: "StoredFile",
  identity: "key",
  fields: { key: field.text(), name: field.text(), content_type: field.text() },
});

const organoMeta = defineMeta({
  aggregate: "Organo",
  identity: "id",
  fields: {
    id: field.text(),
    nombre: field.text(),
    foto: { ...field.embedded(archivoMeta, { nullable: true }), widget: "image" },
    recibo: field.embedded(archivoMeta, { nullable: true }),
  },
});

const FOTO = {
  key: "publico/contenido/01a1ece4998f.jpg",
  name: "Directorio 2026.jpg",
  content_type: "image/jpeg",
  size: 412_000,
  url: "/files/cHVibGljbw.1763600400.Zk3",
  renditions: [
    {
      name: "thumb",
      key: "publico/contenido/01a1ece4998f@thumb.webp",
      content_type: "image/webp",
      size: 9_800,
      width: 320,
      height: 240,
      url: "/files/dGh1bWI.1763600400.Ab1",
    },
  ],
};

test("a field holds a file by its widget, file or image — not by being embedded", () => {
  assert.equal(holdsFile(organoMeta.fields["foto"]), true);
  assert.equal(holdsFile({ widget: "file" }), true);
  assert.equal(holdsFile(organoMeta.fields["recibo"]), false);
  assert.equal(holdsFile(undefined), false);
});

test("a stored file reads as the name it was sent with, never its key nor its JSON", () => {
  assert.equal(textOf(organoMeta, "foto", FOTO, "es"), "Directorio 2026.jpg");
  assert.equal(textOf(organoMeta, "foto", null, "es"), null);
  assert.equal(storedFileOf("publico/contenido/01a1ece4998f.jpg"), null);
});

test("a list shows its files among its columns; other value objects stay a section", () => {
  assert.deepEqual(defaultFields(organoMeta), ["id", "nombre", "foto"]);
});

test("its thumbnail is the thumb rendition, else the original", () => {
  assert.equal(renditionUrl(FOTO, "thumb"), "/files/dGh1bWI.1763600400.Ab1");
  assert.equal(renditionUrl(FOTO, "view"), FOTO.url);
  assert.deepEqual(attachmentOf(FOTO), {
    id: FOTO.key,
    name: "Directorio 2026.jpg",
    type: "image/jpeg",
    size: 412_000,
    url: FOTO.url,
    thumbnail: "/files/dGh1bWI.1763600400.Ab1",
  });
  assert.equal(attachmentOf(undefined), null);
});

test("formatted text reads as its words where there is one line — never its tags", () => {
  const meta = defineMeta({
    aggregate: "Aviso",
    identity: "id",
    fields: {
      id: field.text(),
      cuerpo: { ...field.text({ label: "Cuerpo" }), widget: "html" },
    },
  });
  assert.equal(holdsRichText(meta.fields["cuerpo"]), true);
  assert.equal(holdsRichText(meta.fields["id"]), false);
  assert.equal(
    textOf(
      meta,
      "cuerpo",
      "<h2>Asamblea</h2><p>Se convoca a la <b>asamblea</b>&nbsp;del jueves &amp; viernes.</p>",
    ),
    "Asamblea Se convoca a la asamblea del jueves & viernes.",
  );
  assert.equal(
    richTextPlainOf("<p>a<br>b</p><ul><li>uno</li><li>dos</li></ul>"),
    "a b uno dos",
  );
  assert.equal(richTextPlainOf("&#60;script&#x3E;"), "<script>");
  // Nothing but tags is nothing.
  assert.equal(textOf(meta, "cuerpo", "<p></p>"), null);
});

test("several files read as their names, in a list or in a page of one", () => {
  const varias = defineMeta({
    aggregate: "Entrega",
    identity: "id",
    fields: {
      id: field.text(),
      fotos: { ...field.embedded(archivoMeta, { many: true }), widget: "image" },
    },
  });
  const otra = { ...FOTO, key: "otra", name: "Portón.jpg" };
  assert.equal(
    textOf(varias, "fotos", [FOTO, otra], "es"),
    "Directorio 2026.jpg, Portón.jpg",
  );
  assert.equal(textOf(varias, "fotos", [], "es"), null);
  assert.deepEqual(storedFilesOf({ items: [FOTO, "no es un archivo"], total_count: 9 }), [
    FOTO,
  ]);
  assert.deepEqual(storedFilesOf(null), []);
});

/**
 * Context: a field of several files travels whole, and a file sent is the id its upload answered
 * until a save turns it into the file. Two lists of them are put together by what each file is.
 */
test("two lists of files are put together: what was given and taken out here, over the server's", () => {
  const file = (key: string) => ({ key, name: `${key}.png` });
  const [gate, box, seal, arrived, theirs] = ["gate", "box", "seal", "arrived", "theirs"].map(
    file,
  );
  // The ids a save carried came back as files: what was given since goes after them, once.
  assert.deepEqual(filesOver([gate, "up-1"], [gate, "up-1", "up-2"], [gate, arrived]), [
    gate,
    arrived,
    "up-2",
  ]);
  assert.deepEqual(filesOver(["up-1", "up-2"], ["up-2"], [box, seal]), [seal]);
  // One taken out here and one put there by somebody else: neither undoes the other.
  assert.deepEqual(filesOver([gate, box, seal], [gate, seal], [gate, box, seal, theirs]), [
    gate,
    seal,
    theirs,
  ]);
  // One they took out is not brought back; the one given here still goes.
  assert.deepEqual(filesOver([gate, box], [gate, box, "up-1"], [gate]), [gate, "up-1"]);
  // The answer keeps the new links of the files it holds: the old ones expire.
  const renewed = { ...gate, url: "/files/new" };
  assert.deepEqual(filesOver([gate], [gate, "up-1"], [renewed]), [renewed, "up-1"]);
  assert.deepEqual(filesOver([], [], []), []);
});
