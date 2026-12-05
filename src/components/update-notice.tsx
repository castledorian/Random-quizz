"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { BASE } from "@/lib/base";

/** Version de ce build (identifiant du commit), figée à la publication. Vide en développement. */
const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID || "";

/** Prévient quand une nouvelle version du site est en ligne et propose d'actualiser la page. */
export default function UpdateNotice() {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!CURRENT) return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`${BASE}/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json() as { version?: unknown };
        if (typeof data.version === "string" && data.version && data.version !== CURRENT && !stopped) setAvailable(true);
      } catch { /* Hors connexion : on réessaiera plus tard. */ }
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);
  if (!available || dismissed) return null;
  return <div className="update-notice" role="status" aria-live="polite">
    <RefreshCw size={18} aria-hidden="true" />
    <span>Une nouvelle version est disponible.</span>
    <button className="button button-primary" onClick={() => window.location.reload()}>Actualiser</button>
    <button className="icon-button" onClick={() => setDismissed(true)} aria-label="Plus tard"><X size={16} /></button>
  </div>;
}
