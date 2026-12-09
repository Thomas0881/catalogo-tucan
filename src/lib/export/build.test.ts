import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { emptyCatalog, newPage, newSection } from "../catalog/normalize.ts";
import type { CatalogData, ImageBlock, ProductsBlock } from "../catalog/types.ts";
import { buildExport, cleanName, countEmptySlots, dataScript, defaultZipName, extensionFor, minifyCss, planExport, zipFolder } from "./build.ts";
import { crc32, makeZip } from "./zip.ts";

/** Reads a stored ZIP back: entry names and contents, checking every CRC. */
function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i += 1) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    assert.equal(view.getUint32(local, true), 0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true);
    const data = bytes.subarray(start, start + size);
    assert.equal(crc32(data), view.getUint32(at + 16, true), `crc of ${name}`);
    files.set(name, data);
    at += 46 + nameLength;
  }
  return files;
}

test("crc32 y makeZip", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const files = unzip(makeZip([
    { path: "a/ñandú.txt", data: new TextEncoder().encode("hola") },
    { path: "a/b.bin", data: new Uint8Array([1, 2, 3]) },
  ]));
  assert.deepEqual([...files.keys()], ["a/ñandú.txt", "a/b.bin"]);
  assert.equal(new TextDecoder().decode(files.get("a/ñandú.txt")), "hola");
});

test("nombres de archivo", () => {
  assert.equal(cleanName("Sección Ñandú / Navidad!", "x"), "Seccion-Nandu-Navidad");
  assert.equal(cleanName("   ", "Seccion"), "Seccion");
  assert.equal(defaultZipName("Separata Economía 12"), "separata-economia-12");
  assert.equal(zipFolder("mi catálogo.zip", "T"), "mi-catalogo");
  assert.equal(zipFolder("", "Separata Economía"), "separata-economia");
  assert.equal(extensionFor("image/webp", "x"), "webp");
  assert.equal(extensionFor("", "https://h/a/b.PNG?v=1"), "png");
  assert.equal(extensionFor("application/octet-stream", "https://h/a/b"), "jpg");
  assert.equal(minifyCss("/* c */\na {\n  color: red;\n}\n"), "a{color:red}\n");
  assert.ok(!dataScript({ t: "</script>" }).includes("</script>"));
});

function sample(): CatalogData {
  const data = emptyCatalog();
  const cover = newSection("");
  const spread = { id: "sec_b", title: "Belleza", pages: [newPage("columns"), newPage("columns")] };
  (cover.pages[0].blocks[0] as ImageBlock).items[0].src = "https://s/cover.webp";
  const [a, b] = spread.pages[0].blocks as ImageBlock[];
  a.items[0].src = "https://s/a.webp";
  a.items[0].hotspots = [
    { id: "h1", x: 0.1, y: 0.1, w: 0.2, h: 0.2, label: "Sérum", url: "https://tienda.com/serum" },
    { id: "h2", x: 0.5, y: 0.5, w: 0.2, h: 0.2, label: "Malo", url: "javascript:alert(1)" },
  ];
  b.items[0].src = "https://s/cover.webp"; // the cover again: stored once
  data.sections = [cover, spread];
  return data;
}

test("planExport: rutas por sección y página, sin links inseguros", () => {
  const source = sample();
  const { data, images } = planExport(source);
  assert.deepEqual(
    [...images].map(([src, refs]) => [src, refs[0].base, refs.length]),
    [
      ["https://s/cover.webp", "secciones/01-Portada/pagina-1", 2],
      ["https://s/a.webp", "secciones/02-Belleza/pagina-1-izquierda-1", 1],
    ],
  );
  const a = data.sections[1].pages[0].blocks[0] as ImageBlock;
  assert.deepEqual(a.items[0].hotspots.map((h) => h.id), ["h1"]);
  // The source is untouched.
  assert.equal((source.sections[1].pages[0].blocks[0] as ImageBlock).items[0].hotspots.length, 2);
  assert.equal(countEmptySlots(source), source.sections[1].pages[1].blocks.length);
});

test("buildExport arma el ZIP y avisa las imágenes que fallan", async () => {
  const data = sample();
  const products = newPage("single");
  const block: ProductsBlock = { id: "blk_p", type: "products", columns: 2, items: [
    { id: "it_1", name: "Crema", description: "", price: "$1", oldPrice: "", badge: "", image: "https://s/missing.png" },
  ] };
  products.blocks = [block];
  data.sections.push({ id: "sec_x", title: "", pages: [products] });

  const progress: number[] = [];
  const result = await buildExport(
    { data, title: "Separata <Economía>", accent: "#112233", name: "" },
    {
      fetchImage: async (src) => {
        if (src.includes("missing")) throw new Error("404");
        return { bytes: new TextEncoder().encode(src), type: "image/webp" };
      },
      assets: { js: "/* js */", css: "a { color: red; }" },
      onProgress: (done) => progress.push(done),
      now: new Date(2026, 11, 8),
    },
  );

  assert.equal(result.fileName, "separata-economia.zip");
  assert.deepEqual(result.failed, ["https://s/missing.png"]);
  assert.deepEqual(progress, [0, 1, 2, 3]);
  const files = unzip(result.bytes);
  const names = [...files.keys()];
  assert.deepEqual(names.slice(0, 4), ["separata-economia/index.html", "separata-economia/viewer.css", "separata-economia/viewer.js", "separata-economia/catalog-data.js"]);
  assert.ok(names.includes("separata-economia/secciones/01-Portada/pagina-1.webp"));
  assert.ok(names.includes("separata-economia/secciones/02-Belleza/pagina-1-izquierda-1.webp"));
  assert.equal(names.length, 6);

  const html = new TextDecoder().decode(files.get("separata-economia/index.html"));
  assert.match(html, /<title>Separata &lt;Economía&gt;<\/title>/);
  assert.equal(new TextDecoder().decode(files.get("separata-economia/viewer.css")), "a{color:red}\n");

  const script = new TextDecoder().decode(files.get("separata-economia/catalog-data.js"));
  const sandbox: { TUCAN_CATALOG?: { title: string; accent: string; sections: { label: string; pages: { blocks: { items: Record<string, string>[] }[] }[] }[] } } = {};
  new Function("window", script)(sandbox);
  const out = sandbox.TUCAN_CATALOG!;
  assert.equal(out.title, "Separata <Economía>");
  assert.equal(out.accent, "#112233");
  assert.deepEqual(out.sections.map((s) => s.label), ["Portada", "Sección 1", "Sección 2"]);
  assert.equal(out.sections[0].pages[0].blocks[0].items[0].src, "secciones/01-Portada/pagina-1.webp");
  assert.equal(out.sections[1].pages[0].blocks[1].items[0].src, "secciones/01-Portada/pagina-1.webp");
  assert.equal(out.sections[2].pages[0].blocks[0].items[0].image, "");
});

test("el visor del ZIP es JavaScript válido", () => {
  const js = readFileSync(new URL("../../../public/export/viewer.js", import.meta.url), "utf8");
  assert.doesNotThrow(() => new Function(js));
});
