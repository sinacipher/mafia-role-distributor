"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpLeft, Crown, Crosshair, Fingerprint, Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { SCENARIOS, type ScenarioConfig } from "@/lib/scenarios";

const marks = [Fingerprint, Shield, Crosshair, Crown, Shield];

export default function MafiaApp({ initialSiteBannerImage }: { initialSiteBannerImage: string | null }) {
  const router = useRouter();
  const [scenarios, setScenarios] = useState<ScenarioConfig[]>(SCENARIOS);
  const [siteBannerImage, setSiteBannerImage] = useState<string | null>(initialSiteBannerImage);

  useEffect(() => {
    let active = true;
    fetch("/api/site-config", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (active && Array.isArray(result?.scenarios)) setScenarios(result.scenarios);
        if (active && typeof result?.siteBannerImage === "string") setSiteBannerImage(result.siteBannerImage);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const visibleScenarios = scenarios.filter((scenario) => scenario.enabled !== false);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="روبازی کلاب"><img className="brand-full-logo" src={siteBannerImage || "/brand-full.svg"} alt="روبازی کلاب" fetchPriority="high" decoding="async" /></a>
      </header>

      <motion.main
        className="home-main"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: "easeOut" }}
      >
        <section className="home-heading">
          <p className="eyebrow">RUBAZI CLUB</p>
          <h1>انتخاب سناریو</h1>
          <p>سناریوی بازی را انتخاب کنید.</p>
        </section>

        <section className="scenario-grid" aria-label="سناریوها">
          {visibleScenarios.map((scenario, index) => {
            const Mark = marks[index] ?? Shield;
            const target = scenario.id === "target";
            return (
              <motion.button
                key={scenario.id}
                type="button"
                className={`scenario-card ${target ? "scenario-card-target" : ""}`}
                onClick={() => router.push(`/scenario/${scenario.id}`)}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: 0.16 }}
                aria-label={`انتخاب سناریوی ${scenario.nameFa}`}
              >
                <span className="scenario-card-top">
                  <span className="scenario-icon"><Mark size={19} strokeWidth={1.7} /></span>
                  <ArrowUpLeft size={17} className="scenario-arrow" />
                </span>
                <strong>{scenario.nameFa}</strong>
                <span className="scenario-name-en">{scenario.nameEn}</span>
                <span className="scenario-card-foot">انتخاب سناریو</span>
              </motion.button>
            );
          })}
        </section>
      </motion.main>
    </div>
  );
}