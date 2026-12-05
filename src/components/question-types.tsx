"use client";

import { useState } from "react";
import { Check, RotateCcw, Send, Smartphone } from "lucide-react";
import { AVATARS, AVATAR_COLORS, parseNumber, qtype, QTYPES, SCALE_MAX, type Answer, type QuestionStats, type SnapshotQuestion } from "@/lib/game";

/** Zone de réponse des types qui ne se résument pas à toucher une proposition. La réponse reste modifiable tant que `disabled` est faux. */
export function AnswerPad({ question, disabled, initial, onSubmit }: { question: SnapshotQuestion; disabled: boolean; initial?: Answer | null; onSubmit: (answer: Answer) => void }) {
  const type = qtype(question);
  const [picked, setPicked] = useState<number[]>(Array.isArray(initial) ? initial.filter((v): v is number => typeof v === "number") : []);
  const [text, setText] = useState(typeof initial === "string" || typeof initial === "number" ? String(initial) : "");
  const [scale, setScale] = useState<number | null>(typeof initial === "number" && type === "scale" ? initial : null);
  const [last, setLast] = useState<string | null>(initial === undefined || initial === null ? null : JSON.stringify(initial));
  const options = question.options;
  const send = (value: Answer) => { setLast(JSON.stringify(value)); onSubmit(value); };
  const label = (value: Answer | null, fresh: string) => value !== null && JSON.stringify(value) === last ? "Réponse envoyée" : last === null ? fresh : "Modifier ma réponse";
  const sentNote = last !== null && !disabled ? <p className="qt-sent" role="status"><Check size={15} />Réponse enregistrée : vous pouvez la modifier jusqu’à la fin du temps.</p> : null;

  if (type === "multi") { const value = [...picked].sort((a, b) => a - b); return <div className="qt-pad">
    <p className="qt-hint">Cochez toutes les bonnes réponses.</p>
    <div className="qt-list">{options.map((option, i) => { const on = picked.includes(i); return <button key={i} type="button" className={`qt-choice ${on ? "on" : ""}`} aria-pressed={on} disabled={disabled} onClick={() => setPicked(p => on ? p.filter(v => v !== i) : [...p, i])}><span className="qt-box">{on && <Check size={14} />}</span><span>{option}</span></button>; })}</div>
    <button type="button" className="button button-primary qt-submit" disabled={disabled || !picked.length || JSON.stringify(value) === last} onClick={() => send(value)}>{label(picked.length ? value : null, "Valider")}<Send size={16} /></button>
    {sentNote}
  </div>; }

  if (type === "order") return <div className="qt-pad">
    <p className="qt-hint">Touchez les propositions dans le bon ordre.</p>
    <ol className="qt-sequence">{options.map((_, k) => <li key={k} className={picked[k] !== undefined ? "filled" : ""}>{picked[k] !== undefined
      ? <button type="button" disabled={disabled} onClick={() => setPicked(p => p.slice(0, k))} aria-label={`Retirer ${options[picked[k]]}`}><b>{k + 1}</b><span>{options[picked[k]]}</span></button>
      : <span><b>{k + 1}</b></span>}</li>)}</ol>
    <div className="qt-list">{options.map((option, i) => picked.includes(i) ? null : <button key={i} type="button" className="qt-choice" disabled={disabled} onClick={() => setPicked(p => [...p, i])}><span>{option}</span></button>)}</div>
    <div className="qt-actions">
      <button type="button" className="button button-ghost" disabled={disabled || !picked.length} onClick={() => setPicked([])}><RotateCcw size={15} />Recommencer</button>
      <button type="button" className="button button-primary qt-submit" disabled={disabled || picked.length !== options.length || JSON.stringify(picked) === last} onClick={() => send(picked)}>{label(picked.length === options.length ? picked : null, "Valider")}<Send size={16} /></button>
    </div>
    {sentNote}
  </div>;

  if (type === "scale") return <div className="qt-pad">
    <div className="qt-scale">{Array.from({ length: SCALE_MAX }, (_, i) => <button key={i} type="button" className={scale === i + 1 ? "on" : ""} aria-pressed={scale === i + 1} disabled={disabled} onClick={() => { if (scale !== i + 1) { setScale(i + 1); send(i + 1); } }} aria-label={`Note ${i + 1} sur ${SCALE_MAX}`}>{i + 1}</button>)}</div>
    <div className="qt-scale-labels"><span>Pas du tout</span><span>Tout à fait</span></div>
    {sentNote}
  </div>;

  const numeric = type === "number";
  const parsed = numeric ? parseNumber(text) : text.trim() ? text.trim() : null;
  const submit = () => { if (!disabled && parsed !== null && JSON.stringify(parsed) !== last) send(parsed); };
  return <div className="qt-pad">
    <div className="qt-text-row">
      <input className="text-input qt-input" value={text} disabled={disabled} maxLength={numeric ? 20 : 120} inputMode={numeric ? "decimal" : "text"} autoComplete="off" autoCapitalize="off" aria-label="Votre réponse" placeholder={numeric ? "Votre nombre" : type === "open" ? "Votre réponse…" : "Tapez votre réponse"} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
      <button type="button" className="button button-primary qt-submit" disabled={disabled || parsed === null || JSON.stringify(parsed) === last} onClick={submit}>{label(parsed, "Envoyer")}<Send size={16} /></button>
    </div>
    {sentNote}
  </div>;
}

/** Remplace la grille de propositions des types sans proposition (écran de l’hôte). */
export function StageNote({ question }: { question: SnapshotQuestion }) {
  const info = QTYPES.find(t => t.id === qtype(question));
  return <div className="qt-stage-note"><Smartphone size={26} /><strong>{info?.label}</strong><span>{qtype(question) === "scale" ? `Notez de 1 à ${SCALE_MAX} sur votre téléphone.` : "Répondez sur votre téléphone."}</span></div>;
}

/** Résultats agrégés d’une question révélée : échelle, réponses libres, nombres. */
export function ResultsPanel({ question, stats }: { question: SnapshotQuestion; stats?: QuestionStats }) {
  const type = qtype(question);
  if (!stats) return null;
  if (type === "scale" && stats.counts) {
    const max = Math.max(1, ...stats.counts);
    return <div className="qt-results"><div className="qt-bars">{stats.counts.map((n, i) => <div key={i}><span>{i + 1}</span><i><u style={{ width: `${(n / max) * 100}%` }} /></i><b>{n}</b></div>)}</div><p className="qt-avg">Moyenne : <strong>{stats.avg?.toFixed(1)}</strong> / {SCALE_MAX}</p></div>;
  }
  if ((type === "short" || type === "open" || type === "number") && stats.texts) {
    if (!stats.texts.length) return <div className="qt-results"><p className="qt-avg">Aucune réponse reçue.</p></div>;
    return <div className="qt-results"><ul className="qt-wall">{stats.texts.map((t, i) => <li key={i} className={t.ok === true ? "ok" : t.ok === false ? "ko" : ""}><span className="player-avatar" style={{ background: AVATAR_COLORS[t.avatar] }}>{AVATARS[t.avatar]}</span><span><small>{t.name}</small><strong>{t.text}</strong></span>{t.ok === true && <Check size={16} />}</li>)}</ul></div>;
  }
  return null;
}
