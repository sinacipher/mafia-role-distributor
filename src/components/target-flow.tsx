"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Crown, Fingerprint, Shield, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { secureRandomInt } from "@/lib/distribution";
import { PLAYABLE_SCENARIOS, TARGET_HANDOFF_KEY, type TargetHandoff } from "@/lib/scenarios";

type Stage = "ready" | "reveal" | "choose";

export default function TargetFlow() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("ready");
  const [godfatherPlayerIndex, setGodfatherPlayerIndex] = useState<number | null>(null);
  const [error, setError] = useState("");

  function startDistribution() {
    try {
      setError("");
      setGodfatherPlayerIndex(secureRandomInt(10));
      setStage("reveal");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "توزیع نقش انجام نشد.");
    }
  }

  function selectScenario(scenarioId: string) {
    if (godfatherPlayerIndex === null) return;
    const handoff: TargetHandoff = {
      scenarioId,
      reservedPlayerIndex: godfatherPlayerIndex,
      reservedRoleId: "godfather",
    };
    window.sessionStorage.setItem(TARGET_HANDOFF_KEY, JSON.stringify(handoff));
    router.push(`/scenario/${scenarioId}`);
  }

  function returnHome() {
    router.push("/");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={returnHome} aria-label="بازگشت به نقش‌یار">
          <span className="brand-mark"><Shield size={19} strokeWidth={1.8} /></span>
          <span className="brand-copy"><strong>نقش‌یار</strong><small>تارگت</small></span>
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

          {stage === "reveal" && godfatherPlayerIndex !== null && (
            <motion.section key="reveal" className="flow-panel reveal-panel" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -10 }}>
              <span className="privacy-pill"><span /> فقط برای بازیکن {godfatherPlayerIndex + 1}</span>
              <motion.div className="role-card role-card-godfather" initial={{ rotateY: 85, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: 0.62, ease: [0.2, 0.7, 0.2, 1] }}>
                <span className="role-card-emblem"><Crown size={34} strokeWidth={1.4} /></span>
                <strong>پدرخوانده</strong>
                <span className="team-pill mafia-pill">مافیا</span>
              </motion.div>
              <button className="primary-button full-button" onClick={() => setStage("choose")}>پنهان کردن و ادامه <ArrowRight size={16} /></button>
            </motion.section>
          )}

          {stage === "choose" && (
            <motion.section key="choose" className="choose-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <span className="stage-mark"><Crown size={21} /></span>
              <h1>انتخاب سناریو</h1>
              <div className="target-choice-grid">
                {PLAYABLE_SCENARIOS.filter((scenario) => ["negotiator", "bazpors", "nomayandeh"].includes(scenario.id)).map((scenario) => (
                  <button key={scenario.id} className="target-choice" onClick={() => selectScenario(scenario.id)}>
                    <span className="target-choice-icon"><Users size={18} /></span>
                    <strong>{scenario.nameFa}</strong>
                    <span className="target-choice-link">انتخاب <ArrowRight size={14} /></span>
                  </button>
                ))}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
