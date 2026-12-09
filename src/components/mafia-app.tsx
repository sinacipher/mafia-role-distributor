"use client";

import Image from "next/image";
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
  const scenarios = initialScenarios;
  const scenarioImages = initialScenarioImages;
  const siteBannerImage = initialSiteBannerImage;



  const visibleScenarios = scenarios.filter((scenario) => scenario.enabled !== false);

  return (
    <div className="app-shell">
      <header className="topbar topbar-home">
        <a className="brand" href="/" aria-label="روبازی کلاب">
          <Image
            className="brand-full-logo"
            src={siteBannerImage || "/brand-full.svg"}
            alt="روبازی کلاب"
            width={440}
            height={248}
            sizes="(max-width: 600px) 220px, (max-width: 1200px) 900px, 1344px"
            quality={60}
            loading="eager"
            fetchPriority="auto"
          />
        </a>
      </header>

      <main className="home-main">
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
              <button
                key={scenario.id}
                type="button"
                className={`scenario-card ${target ? "scenario-card-target" : ""}`}
                onClick={() => router.push(`/scenario/${scenario.id}`)}
                style={{ animationDelay: `${Math.min(index * 14, 140)}ms` }}
                aria-label={`انتخاب سناریوی ${scenario.nameFa}`}
                onMouseEnter={() => router.prefetch(`/scenario/${scenario.id}`)}
              >
                {scenarioImages[scenario.id] && (
                  <Image
                    className="scenario-card-image"
                    src={scenarioImages[scenario.id]}
                    alt=""
                    fill
                    sizes="(max-width: 600px) calc(100vw - 42px), (max-width: 900px) 50vw, 33vw"
                    quality={58}
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                  />
                )}
                <span className="scenario-card-top">
                  <span className="scenario-icon"><Mark size={19} strokeWidth={1.7} /></span>
                  <ArrowUpLeft size={17} className="scenario-arrow" />
                </span>
                <strong>{scenario.nameFa}</strong>
                <span className="scenario-name-en">{scenario.nameEn}</span>
                <span className="scenario-card-foot">انتخاب سناریو</span>
              </button>
            );
          })}
        </section>
      </main>
    </div>
  );
}