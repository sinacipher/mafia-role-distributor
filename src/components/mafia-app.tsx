"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpLeft, Crown, Crosshair, Fingerprint, Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { SCENARIOS, type ScenarioConfig } from "@/lib/scenarios";

const marks = [Fingerprint, Shield, Crosshair, Crown, Shield];

export default function MafiaApp({
  initialSiteBannerImage,
  initialScenarios,
  initialScenarioImages,
}: {
  initialSiteBannerImage: string | null;
  initialScenarios: ScenarioConfig[];
  initialScenarioImages: Record<string, string>;
}) {
  const router = useRouter();
  const [scenarios, setScenarios] = useState<ScenarioConfig[]>(initialScenarios);
  const [scenarioImages, setScenarioImages] = useState<Record<string, string>>(initialScenarioImages);
  const [siteBannerImage, setSiteBannerImage] = useState<string | null>(initialSiteBannerImage);



  const visibleScenarios = scenarios.filter((scenario) => scenario.enabled !== false);

  return (
    <div className="app-shell">
      <motion.header
        className="topbar topbar-home"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: .18, ease: [.22, 1, .36, 1] }}
      >
        <a className="brand" href="/" aria-label="روبازی کلاب"><img className="brand-full-logo" src={siteBannerImage || "/brand-full.svg"} alt="روبازی کلاب" fetchPriority="high" decoding="async" /></a>
      </motion.header>

      <motion.main
        className="home-main"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: .18, ease: [.22, 1, .36, 1] }}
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
                initial={{ opacity: 0, y: 14, scale: .99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: -6, scale: 1.018 }}
                whileTap={{ scale: .975 }}
                transition={{
                  delay: index * .012,
                  duration: .18,
                  ease: [.22, 1, .36, 1],
                  layout: { duration: .2, ease: [.22, 1, .36, 1] },
                }}
                aria-label={`انتخاب سناریوی ${scenario.nameFa}`}
                onMouseEnter={() => router.prefetch(`/scenario/${scenario.id}`)}
              >
                {scenarioImages[scenario.id] && (
                  <img
                    className="scenario-card-image"
                    src={scenarioImages[scenario.id]}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                )}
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