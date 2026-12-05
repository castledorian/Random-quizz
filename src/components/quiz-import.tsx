"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui";
import { qtype, QTYPES, type Question } from "@/lib/game";
import { buildPrompt, IMPORT_MAX, parseQuizText, type ImportLevel } from "@/lib/quiz-import";

/** Fenêtre « Importer une liste » : un modèle à copier chez une IA, puis la réponse à coller. */
export default function QuizImport({ room, onImport, onClose }: { room: number; onImport: (questions: Question[]) => void; onClose: () => void }) {
  const [theme, setTheme] = useState("");
  const [count, setCount] = useState(10);
  const [level, setLevel] = useState<ImportLevel>("mixte");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const prompt = useMemo(() => buildPrompt(theme, count, level), [theme, count, level]);
  const result = useMemo(() => parseQuizText(text), [text]);
  const usable = result.questions.slice(0, room);
  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
    catch { document.querySelector<HTMLTextAreaElement>("#import-prompt")?.select(); }
  }
  return <Modal title="Importer une liste de questions" onClose={onClose} wide>
    <div className="import-steps">
      <section>
        <h3><span>1</span>Demandez à une IA</h3>
        <div className="import-fields">
          <label className="field-label" htmlFor="import-theme">Thème<input id="import-theme" className="text-input" maxLength={80} placeholder="Ex. Les années 90" value={theme} onChange={e => setTheme(e.target.value)} /></label>
          <label className="field-label" htmlFor="import-count">Questions<select id="import-count" className="text-input" value={count} onChange={e => setCount(Number(e.target.value))}>{[5, 10, 15, 20, 30].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label className="field-label" htmlFor="import-level">Difficulté<select id="import-level" className="text-input" value={level} onChange={e => setLevel(e.target.value as ImportLevel)}>{(["facile", "moyen", "difficile", "mixte"] as const).map(l => <option key={l} value={l}>{l}</option>)}</select></label>
        </div>
        <textarea id="import-prompt" className="text-input import-prompt" readOnly rows={4} value={prompt} aria-label="Demande à copier dans l’IA" />
        <button className="button button-soft" onClick={() => void copy()}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Copié" : "Copier la demande"}</button>
      </section>
      <section>
        <h3><span>2</span>Collez sa réponse</h3>
        <textarea id="import-text" className="text-input import-text" rows={8} placeholder="Collez ici la liste de questions" aria-label="Réponse de l’IA" value={text} onChange={e => setText(e.target.value)} />
        {text.trim() && <div className="import-result" aria-live="polite">
          <strong>{result.questions.length ? `${result.questions.length} question${result.questions.length > 1 ? "s" : ""} reconnue${result.questions.length > 1 ? "s" : ""}` : "Aucune question reconnue"}</strong>
          {result.questions.length > 0 && <ol>{result.questions.slice(0, 4).map(q => <li key={q.id}><span>{QTYPES.find(t => t.id === qtype(q))?.label}</span>{q.prompt}</li>)}{result.questions.length > 4 && <li className="import-more">… et {result.questions.length - 4} autre{result.questions.length - 4 > 1 ? "s" : ""}</li>}</ol>}
          {result.warnings.length > 0 && <ul>{result.warnings.slice(0, 4).map(w => <li key={w}>{w}</li>)}{result.warnings.length > 4 && <li>… et {result.warnings.length - 4} autre{result.warnings.length - 4 > 1 ? "s" : ""} remarque{result.warnings.length - 4 > 1 ? "s" : ""}</li>}</ul>}
          {result.questions.length > room && <p>Il reste de la place pour {room} question{room > 1 ? "s" : ""} sur {IMPORT_MAX} : les suivantes ne seront pas ajoutées.</p>}
        </div>}
      </section>
    </div>
    <div className="modal-actions"><button className="button button-soft" onClick={onClose}>Annuler</button><button className="button button-primary" disabled={!usable.length} onClick={() => { onImport(usable); onClose(); }}><Sparkles size={16} />Ajouter {usable.length || ""} question{usable.length > 1 ? "s" : ""}</button></div>
  </Modal>;
}
