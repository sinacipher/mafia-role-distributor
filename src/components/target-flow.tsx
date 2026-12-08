"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Crown, Fingerprint, Shield, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TARGET_HANDOFF_KEY } from "@/lib/scenarios";

type Stage = "ready";

export default function TargetFlow() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("ready");
  const [error, setError] = useState("");

  function startDistribution() {
    try {
      setError("");
      window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
      router.push("/scenario/target");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "توزیع نقش انجام نشد.");
    }
  }

  function returnHome() {
    router.push("/");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={returnHome} aria-label="بازگشت به RB Rubazi club">
          <span className="brand-mark">RB</span>
          <span className="brand-copy"><strong>RB</strong><small>Rubazi club · تارگت</small></span>
        </button>
        <button className="text-button" onClick={returnHome}>بازگشت</button>
      </header>

      <main className="flow-main">
        <AnimatePresence mode="wait">
          {stage === "ready" && (
            <motion.section key="ready" className="flow-panel target-ready" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <span className="stage-mark"><Fingerprint size={22} /></span>
              <h1>تارگت</h1>
              <button className="primary-button full-button target-main-action" onClick={startDistribution}>پخش نقش‌ها <ArrowRight size={17} /></button>
              {error && <p className="inline-error">{error}</p>}
            </motion.section>
          )}


        </AnimatePresence>
      </main>
    </div>
  );
}
