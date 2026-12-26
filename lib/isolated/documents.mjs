// Point d'entrée du processus isolé. Une tâche connue, des octets en entrée, du JSON en sortie, puis il s'arrête.
import { docxText, xlsxRows } from "../office-docs.mjs";
import { previewOffers } from "../data-import.mjs";
import { readPdf } from "../pdf-reader.mjs";
import { readJobPilotPdf } from "../pdf-text.mjs";

const TASKS = {
  docx: (bytes) => docxText(bytes),
  xlsx: (bytes) => xlsxRows(bytes),
  "jobpilot-pdf": (bytes) => readJobPilotPdf(bytes),
  pdf: (bytes) => readPdf(bytes),
  offers: (bytes, { format, mapping }) => previewOffers(bytes, format, mapping),
};
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = Buffer.concat(chunks),
  end = input.indexOf(10);
let answer;
try {
  const { task, options } = JSON.parse(input.subarray(0, end).toString("utf8"));
  if (!Object.hasOwn(TASKS, task)) throw Error("Analyse inconnue.");
  answer = { value: TASKS[task](input.subarray(end + 1), options) };
} catch (error) {
  answer = { error: String(error?.message || "Document illisible.").slice(0, 300), status: 400 };
}
process.stdout.write(JSON.stringify(answer));
