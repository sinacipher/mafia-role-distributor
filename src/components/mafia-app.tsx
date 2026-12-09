"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    for (const scenario of initialScenarios) {
      if (scenario.enabled !== false) router.prefetch(`/scenario/${scenario.id}`);
    }
    router.prefetch("/target");
    let active = true;
    fetch("/api/site-config", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (active && Array.isArray(result?.scenarios)) setScenarios(result.scenarios);
        if (active && typeof result?.siteBannerImage === "string") setSiteBannerImage(result.siteBannerImage);
        if (active && result?.scenarioImages && typeof result.scenarioImages === "object") setScenarioImages(result.scenarioImages);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const visibleScenarios = scenarios.filter((scenario) => scenario.enabled !== false);

  return (
    <div className="app-shell">
      <motion.header
        className="topbar topbar-home"
        initial={{ opacity: 0, y: -22, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ type: "spring", stiffness: 190, damping: 27, mass: .65 }}
      >
        <a className="brand" href="/" aria-label="روبازی کلاب"><img className="brand-full-logo" src={siteBannerImage || "/brand-full.svg"} alt="روبازی کلاب" fetchPriority="high" decoding="async" /></a>
      </motion.header>

      <motion.main
        className="home-main"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: .24, ease: [.22, 1, .36, 1] }}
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
                initial={{ opacity: 0, y: 30, scale: .965, filter: "blur(7px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                whileHover={{ y: -6, scale: 1.018 }}
                whileTap={{ scale: .975 }}
                transition={{
                  delay: index * .018,
                  duration: .28,
                  ease: [.22, 1, .36, 1],
                  layout: { duration: .62, ease: [.22, 1, .36, 1] },
                }}
                aria-label={`انتخاب سناریوی ${scenario.nameFa}`}
                style={scenarioImages[scenario.id] ? {
                  backgroundImage: `linear-gradient(145deg, rgba(9,10,12,.87), rgba(9,10,12,.77)), url("${scenarioImages[scenario.id]}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                } : undefined}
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