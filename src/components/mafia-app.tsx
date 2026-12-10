import Image from "next/image";
import Link from "next/link";
import { ArrowUpLeft, Crown, Crosshair, Fingerprint, Shield } from "lucide-react";
import type { ScenarioConfig } from "@/lib/scenarios";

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
            sizes="(max-width: 600px) min(264px, 69.6vw), 270px"
            quality={48}
            loading="eager"
            fetchPriority="auto"
          />
          <span className="mobile-brand-short">RUBAZI CLUB</span>
        </a>
        <div className="mobile-brand-title">
          <span>روبازی کلاب</span>
          <span className="mobile-brand-mark" aria-hidden="true">◇</span>
        </div>
      </header>

      <main className="home-main">
        <section className="mobile-home-hero">
          <div className="mobile-hero-copy">
            <span>باشگاه بازی مافیا</span>
            <h2>نقش‌ها رو<br />محرمانه نگه دار.</h2>
            <p>پخش خصوصی کارت، با یک گوشی</p>
          </div>
          <div className="mobile-hero-art" aria-hidden="true">
            <div className="mobile-art-card mobile-art-card-back" />
            <div className="mobile-art-card mobile-art-card-front">
              <Image src="/fox-icon.svg?v=3" alt="" width={104} height={104} />
            </div>
          </div>
        </section>
        <section className="home-heading">
          <p className="eyebrow">RUBAZI CLUB</p>
          <p className="mobile-scenario-count">۹ سناریو</p>
          <h1>انتخاب سناریو</h1>
          <p>سناریوی بازی را انتخاب کنید.</p>
        </section>

        <section className="scenario-grid" aria-label="سناریوها">
          {visibleScenarios.map((scenario, index) => {
            const Mark = marks[index] ?? Shield;
            const target = scenario.id === "target";
            return (
              <Link
                key={scenario.id}
                href={`/scenario/${scenario.id}`}
                className={`scenario-card ${target ? "scenario-card-target" : ""}`}
                style={{ animationDelay: `${Math.min(index * 14, 140)}ms` }}
                aria-label={`انتخاب سناریوی ${scenario.nameFa}`}
              >
                {scenarioImages[scenario.id] && (
                  <Image
                    className="scenario-card-image"
                    src={scenarioImages[scenario.id]}
                    alt=""
                    fill
                    sizes="(max-width: 600px) min(520px, calc(100vw - 28px)), (max-width: 900px) calc(50vw - 29px), 350px"
                    quality={42}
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
                <span className="scenario-meta-mobile">{scenario.deck.length} بازیکن</span>
                <span className="scenario-card-foot">انتخاب سناریو</span>
              </Link>
            );
          })}
        </section>
        <div className="mobile-privacy-note">
          <span>بدون ثبت نام بازیکنان؛ نقش‌ها پنهان می‌مانند.</span>
          <span aria-hidden="true">▣</span>
        </div>
      </main>
    </div>
  );
}