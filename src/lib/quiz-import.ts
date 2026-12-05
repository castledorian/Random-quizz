import { normalizeText, validateQuestions, type Question } from "@/lib/game";

/**
 * Import d'une liste de questions collée depuis une IA (ChatGPT, Claude, Gemini…) ou écrite à la main.
 * Le site n'appelle aucune IA lui-même : il fournit un modèle de demande, puis lit la réponse.
 */
export type ImportLevel = "facile" | "moyen" | "difficile" | "mixte";
export const IMPORT_MAX = 30;

export function buildPrompt(theme: string, count: number, level: ImportLevel): string {
  const subject = theme.trim() || "(écrivez votre thème ici)";
  return `Tu es un auteur de quiz de soirée. Écris ${count} questions en français sur le thème : « ${subject} ». Difficulté : ${level}.

Règles :
- 4 réponses par question (A, B, C, D), dont une seule est correcte, à des positions variées.
- Des faits vérifiables et non ambigus, sans question dépendant de l'actualité récente.
- Une explication d'une phrase, avec si possible une anecdote.
- Tu peux glisser quelques questions Vrai ou faux (deux réponses : A) Vrai, B) Faux).

Format STRICT : aucune introduction, aucune conclusion, pas de gras, une ligne vide entre deux questions.

Q: Quelle est la capitale de l'Australie ?
A) Sydney
B) Melbourne
C) Canberra
D) Perth
Réponse: C
Explication: Canberra a été choisie comme compromis entre Sydney et Melbourne.`;
}

type Option = { text: string; star: boolean };
type Block = { prompt: string; opts: Option[]; answer?: string; explain?: string; closed?: boolean };
export type ImportResult = { questions: Question[]; warnings: string[] };

const FENCE = /^\s*```/;
const Q_START = /^\s*(?:Q(?:uestion)?\s*\d*\s*[:.)\-]|\d{1,2}\s*[.):\-])\s*(\S.*)$/i;
const OPTION = /^\s*(?:[-*•]\s*)?\(?([A-Fa-f])\s*[.):\]]\s*(\S.*)$/;
const ANSWER = /^\s*(?:bonnes?\s+)?(?:r[ée]ponses?|answers?|solution|correct(?:e)?)\s*[:=\-]\s*(\S.*)$/i;
const EXPLAIN = /^\s*(?:explications?|explanation|anecdote|info)\s*[:=\-]\s*(.*)$/i;
const STAR = /\s*(?:\*+|✓|✔|\((?:correct|bonne r[ée]ponse|vrai)\))\s*$/i;

const clean = (line: string) => line.replace(/\*\*|__|`/g, "").replace(/^\s*>\s?/, "").replace(/^\s*#+\s*/, "").trimEnd();

function lettersOrTexts(value: string, options: Option[]): number[] {
  const found: number[] = [];
  for (const token of value.split(/[,;&+]|\bet\b|\band\b/i).map(t => t.trim()).filter(Boolean)) {
    const letter = token.match(/^\(?([A-Fa-f])\)?(?:\s*[.):\-].*)?$/);
    let index = letter ? letter[1].toUpperCase().charCodeAt(0) - 65 : -1;
    if (index < 0 || index >= options.length) index = options.findIndex(o => normalizeText(o.text) === normalizeText(token.replace(/^\(?[A-Fa-f]\)?\s*[.):\-]\s*/, "")));
    if (index >= 0 && index < options.length && !found.includes(index)) found.push(index);
  }
  return found;
}

function build(block: Block, n: number, warnings: string[]): Question | null {
  const label = `Question ${n}`;
  const prompt = block.prompt.trim();
  if (prompt.length < 3) { warnings.push(`${label} : énoncé trop court, ignorée.`); return null; }
  const base = { id: crypto.randomUUID(), prompt, explanation: (block.explain ?? "").trim().slice(0, 700), category: "Mon quiz" };
  let options = block.opts;
  const words = options.map(o => normalizeText(o.text));
  const isTrueFalse = (options.length === 2 && words.includes("vrai") && words.includes("faux")) || (options.length === 0 && ["vrai", "faux"].includes(normalizeText(block.answer ?? "")));
  if (isTrueFalse) {
    options = [{ text: "Vrai", star: false }, { text: "Faux", star: false }].map(o => ({ ...o, star: block.opts.some(x => x.star && normalizeText(x.text) === normalizeText(o.text)) }));
    const wanted = block.answer !== undefined ? normalizeText(block.answer) : "";
    let correct = options.findIndex(o => o.star);
    if (block.answer !== undefined) {
      const letterIndex = block.opts.length === 2 ? lettersOrTexts(block.answer, block.opts)[0] : undefined;
      correct = letterIndex !== undefined ? (normalizeText(block.opts[letterIndex].text) === "vrai" ? 0 : 1) : wanted.startsWith("vrai") ? 0 : wanted.startsWith("faux") ? 1 : correct;
    }
    if (correct < 0) { warnings.push(`${label} : bonne réponse introuvable, ignorée.`); return null; }
    return { ...base, options: ["Vrai", "Faux"], correct, type: "truefalse" };
  }
  if (options.length === 0) {
    const answers = (block.answer ?? "").split(/\s*(?:\/|;|\bou\b)\s*/i).map(a => a.trim()).filter(Boolean).slice(0, 8);
    if (!answers.length) { warnings.push(`${label} : ni réponses proposées ni réponse attendue, ignorée.`); return null; }
    return { ...base, options: [], correct: 0, type: "short", answers };
  }
  if (options.length !== 4) { warnings.push(`${label} : ${options.length} réponses au lieu de 4 (A à D), ignorée.`); return null; }
  let corrects = block.answer !== undefined ? lettersOrTexts(block.answer, options) : [];
  if (!corrects.length) corrects = options.flatMap((o, i) => o.star ? [i] : []);
  if (!corrects.length) { warnings.push(`${label} : bonne réponse introuvable, ignorée.`); return null; }
  const texts = options.map(o => o.text.trim());
  return corrects.length === 1
    ? { ...base, options: texts, correct: corrects[0] }
    : { ...base, options: texts, correct: corrects[0], corrects: [...corrects].sort(), type: "multi" };
}

function parseText(text: string): Block[] {
  const blocks: Block[] = []; let cur: Block | null = null;
  // Une phrase d'introduction ou de conclusion de l'IA (sans réponses ni solution) n'est pas une question.
  const flush = () => { if (cur && (cur.opts.length || cur.answer !== undefined)) blocks.push(cur); cur = null; };
  for (const raw of text.split(/\r?\n/)) {
    if (FENCE.test(raw)) continue;
    const line = clean(raw);
    if (!line.trim()) { if (cur && cur.answer !== undefined) cur.closed = true; continue; }
    const answer = line.match(ANSWER); const explain = line.match(EXPLAIN);
    if (cur && !cur.closed && answer && cur.answer === undefined) { cur.answer = answer[1].trim(); continue; }
    if (cur && !cur.closed && explain) { cur.explain = explain[1].trim(); continue; }
    const option = cur && !cur.closed && cur.answer === undefined ? line.match(OPTION) : null;
    if (cur && option) { cur.opts.push({ text: option[2].replace(STAR, ""), star: STAR.test(option[2]) }); continue; }
    const start = line.match(Q_START);
    if (start) { flush(); cur = { prompt: start[1].trim(), opts: [] }; continue; }
    if (cur && !cur.closed) {
      if (cur.explain !== undefined) cur.explain += ` ${line.trim()}`;
      else if (!cur.opts.length && cur.answer === undefined) cur.prompt += ` ${line.trim()}`;
      else if (cur.opts.length && cur.answer === undefined) cur.opts[cur.opts.length - 1].text += ` ${line.trim()}`;
      continue;
    }
    flush(); cur = { prompt: line.trim(), opts: [] };
  }
  flush();
  return blocks;
}

/** Cherche un tableau de questions JSON, dans la forme du site ou sous une forme libre. */
function parseJson(text: string): Block[] | Question[] | null {
  const body = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  if (!/^[[{]/.test(body)) return null;
  let data: unknown; try { data = JSON.parse(body); } catch { return null; }
  const list = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { questions?: unknown }).questions) ? (data as { questions: unknown[] }).questions : null;
  if (!list) return null;
  const native: unknown = list.map(q => ({ category: "Mon quiz", explanation: "", ...(q as object), id: crypto.randomUUID() }));
  if (validateQuestions(native)) return native.map(q => ({ ...q, category: "Mon quiz" }));
  return list.map((raw): Block => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const str = (v: unknown) => typeof v === "string" ? v : "";
    const options = [r.options, r.answers, r.choices, r.reponses].find(Array.isArray) as unknown[] | undefined;
    const given = r.correct ?? r.answer ?? r.reponse ?? r.bonneReponse;
    return {
      prompt: str(r.prompt) || str(r.question) || str(r.q) || str(r.enonce),
      opts: (options ?? []).map(o => ({ text: String(o), star: false })),
      answer: typeof given === "number" ? String.fromCharCode(64 + given) : typeof given === "string" ? given : undefined,
      explain: str(r.explanation) || str(r.explication),
    };
  });
}

export function parseQuizText(text: string): ImportResult {
  const warnings: string[] = [];
  const parsed = text.trim() ? parseJson(text) ?? parseText(text) : [];
  const questions: Question[] = [];
  parsed.forEach((item, i) => {
    const q = "id" in item ? item as Question : build(item as Block, i + 1, warnings);
    if (!q) return;
    if (!validateQuestions([q])) { warnings.push(`Question ${i + 1} : format non reconnu, ignorée.`); return; }
    questions.push(q);
  });
  if (questions.length > IMPORT_MAX) warnings.push(`Un quiz contient au plus ${IMPORT_MAX} questions : les suivantes seront ignorées.`);
  return { questions: questions.slice(0, IMPORT_MAX), warnings };
}
