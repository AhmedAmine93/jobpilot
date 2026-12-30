// Ollama simulé, chargé avant le serveur. Il se comporte comme GPT-OSS : il réfléchit d'abord, et sa réflexion se compte
// dans la réponse. JP_OLLAMA : fichier qui donne la réponse suivante et garde les demandes reçues.
import fs from "node:fs";
import os from "node:os";

// La charge de la machine d'essai ne décide pas du résultat ; un PC trop chargé a ses propres essais.
os.loadavg = () => [0, 0, 0];

const file = process.env.JP_OLLAMA;
const real = globalThis.fetch;
const digest = "a".repeat(64);
const GIB = 1073741824;
const line = (o) => new TextEncoder().encode(JSON.stringify(o) + "\n");
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input?.url ?? input));
  if (url.port !== "11434") return real(input, options);
  const plan = JSON.parse(fs.readFileSync(file, "utf8"));
  if (plan.down) throw new TypeError("fetch failed");
  const model = plan.model ?? "gpt-oss:20b";
  if (url.pathname === "/api/tags") return Response.json({ models: [{ name: model, size: (plan.gib ?? 1) * GIB, digest }] });
  if (url.pathname === "/api/ps")
    return Response.json({
      models: [{ name: model, size: GIB, size_vram: (plan.gpu ?? 1) * GIB, context_length: 4096 }],
    });
  if (url.pathname === "/api/show")
    return Response.json({
      capabilities: ["completion", "tools", "thinking"],
      thinking: { values: ["low", "medium", "high"], default: "medium" },
    });
  if (url.pathname !== "/api/chat") return Response.json({});
  const body = JSON.parse(options.body);
  fs.appendFileSync(file + ".demandes", JSON.stringify(body) + "\n");
  // Réflexion trop longue pour la place donnée : réponse vide, comme le vrai modèle.
  const thinking = plan.thinking ?? 180,
    short = body.options.num_predict <= thinking + 20;
  const text = short ? "" : (plan.reply ?? "D’accord."),
    end = {
      done: true,
      done_reason: short ? "length" : "stop",
      prompt_eval_count: 900,
      eval_count: Math.min(body.options.num_predict, thinking + Math.ceil(text.length / 4)),
      eval_duration: 4e9,
    };
  if (!body.stream) return Response.json({ message: { role: "assistant", content: text }, ...end });
  const parts = text.match(/[\s\S]{1,9}/g) ?? [];
  return new Response(
    new ReadableStream({
      async start(c) {
        c.enqueue(line({ message: { role: "assistant", content: "", thinking: "…" }, done: false }));
        for (const part of parts) {
          if (options.signal?.aborted) return c.error(options.signal.reason);
          c.enqueue(line({ message: { role: "assistant", content: part }, done: false }));
          await new Promise((r) => setTimeout(r, plan.delay ?? 1));
        }
        c.enqueue(line({ message: { role: "assistant", content: "" }, ...end }));
        c.close();
      },
    }),
  );
};
