// Lecture d'un document apporté par l'utilisateur : contrôle du format, puis analyse dans un processus isolé.
import path from "node:path";
import { tidy } from "./pdf-text.mjs";
import { parseIsolated, runTools } from "./sandbox.mjs";
const MAX_TEXT = 60000,
  MAX_OUTPUT = 500000;
// Reconnaître une image sans outil externe : les systèmes récents savent le faire eux-mêmes.
const BY_HAND =
  {
    win32: "Ouvre-le à l’écran, puis Outil Capture d’écran → Actions de texte → Copier tout le texte, et colle-le ici.",
    darwin: "Ouvre-le dans Aperçu, sélectionne le texte, copie-le et colle-le ici.",
  }[process.platform] ?? "Copie le texte à la main, ou installe Tesseract et bubblewrap pour le lire ici.";
const fail = (message) => {
  throw Object.assign(Error(message), { status: 400 });
};
export async function runPoppler(
  bytes,
  { command = process.env.JOBPILOT_PDFTOTEXT || "pdftotext", timeout = 15000, strict = false } = {},
) {
  try {
    return await runTools(
      bytes,
      "cv.pdf",
      (file) => [[command, ["-f", "1", "-l", "30", "-layout", "-enc", "UTF-8", file, "-"]]],
      { timeout, maxOutput: MAX_OUTPUT, strict },
    );
  } catch (e) {
    throw e.code === "ENOENT" ? Object.assign(Error("Poppler (pdftotext) n’est pas installé."), { code: "ENOENT" }) : e;
  }
}
export async function extractPdfText(bytes, { runner = runPoppler, strict = false } = {}) {
  try {
    if (bytes.length > 3 * 1024 * 1024 || bytes.subarray(0, 5).toString() !== "%PDF-")
      return { ok: false, error: "PDF invalide ou trop volumineux." };
    const native = bytes.subarray(0, 40).includes("% JobPilot CV") ? await parseIsolated("jobpilot-pdf", bytes) : null;
    let engine = native ? "JobPilot" : "Poppler",
      raw = native;
    if (!native)
      try {
        raw = await runner(bytes, { strict });
      } catch (e) {
        if (!["NOT_ISOLATED", "ENOENT"].includes(e.code)) throw e;
        // Outil externe absent ou non isolé par ce système : notre lecteur, dans son processus sans droits.
        engine = "Lecteur intégré";
        raw = (await parseIsolated("pdf", bytes))?.text;
      }
    raw = tidy(raw);
    if (!raw) return { ok: false, error: "Aucun texte lisible : ce PDF est sans doute scanné. " + BY_HAND };
    return {
      ok: true,
      text: raw.slice(0, MAX_TEXT),
      engine,
      truncated: raw.length > MAX_TEXT,
      warning:
        engine === "JobPilot"
          ? "Vérifie les sauts de ligne et la mise en page."
          : "Les 30 premières pages au maximum sont analysées. Vérifie la mise en ordre des colonnes et des dates.",
    };
  } catch (e) {
    return { ok: false, error: String(e.message || "Extraction PDF impossible.").slice(0, 300) };
  }
}
const SIGNATURES = {
  docx: (b) => b.readUInt32LE(0) === 0x04034b50,
  pdf: (b) => b.subarray(0, 5).toString() === "%PDF-",
  png: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  jpg: (b) => b[0] === 255 && b[1] === 216 && b[2] === 255,
};
// Le format annoncé doit être celui du contenu. L'analyse a lieu dans un processus isolé (sandbox.mjs).
export async function previewDocument(bytes, format, { ocr = false, strict = false } = {}) {
  if (!Object.hasOwn(SIGNATURES, format)) fail("Format non pris en charge.");
  if (bytes.length < 8 || !SIGNATURES[format](bytes)) fail("Signature du fichier invalide.");
  if (format === "docx") return parseIsolated("docx", bytes);
  if (format === "pdf") {
    const result = await extractPdfText(bytes, { strict });
    if (result.ok || !ocr) return result;
  }
  const read = (image) => ["tesseract", [image, "stdout", "-l", "fra+eng"]];
  let raw;
  try {
    raw = await runTools(
      bytes,
      "input." + format,
      (file, work) =>
        format === "pdf"
          ? [
              [
                "pdftoppm",
                ["-f", "1", "-l", "1", "-scale-to", "1800", "-png", "-singlefile", file, path.join(work, "page")],
              ],
              read(path.join(work, "page.png")),
            ]
          : [read(file)],
      { maxOutput: 250000, strict },
    );
  } catch (e) {
    if (e.code === "ENOENT") fail("Moteur OCR local absent. " + BY_HAND);
    if (e.code === "NOT_ISOLATED")
      throw Object.assign(Error("Image non lue : ce système n’isole pas l’outil de reconnaissance. " + BY_HAND), {
        status: 409,
      });
    throw e.status ? e : Object.assign(e, { status: 400 });
  }
  const text = raw.trim().slice(0, 60000);
  if (!text) fail("Aucun texte reconnu.");
  return {
    ok: true,
    text,
    engine: "Tesseract local",
    warning:
      format === "pdf"
        ? "OCR première page uniquement ; contrôle toutes les dates et colonnes."
        : "Relis le texte OCR avant de l’utiliser.",
  };
}
