"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowUpLeft, Crown, Crosshair, Fingerprint, Shield } from "lucide-react";
import type { ScenarioConfig } from "@/lib/scenarios";

const marks = [Fingerprint, Shield, Crosshair, Crown, Shield];
const HOME_PRELOADED_ASSETS_KEY = "rb.preloaded-assets.v1";

type PreloadAsset = {
  src: string;
  width: number;
  height: number;
  sizes: string;
  quality: number;
};

export default function MafiaApp({
  initialSiteBannerImage,
  initialScenarios,
  initialScenarioImages,
  initialRoleImages,
  initialHiddenRoleBackgroundImage,
}: {
  initialSiteBannerImage: string | null;
  initialScenarios: ScenarioConfig[];
  initialScenarioImages: Record<string, string>;
  initialRoleImages: Record<string, string>;
  initialHiddenRoleBackgroundImage: string | null;
}) {
  const scenarios = initialScenarios;
  const scenarioImages = initialScenarioImages;
  const siteBannerImage = initialSiteBannerImage;
  const roleImages = initialRoleImages;

  const visibleScenarios = scenarios.filter((scenario) => scenario.enabled !== false);
  const [assetLoadCount, setAssetLoadCount] = useState(0);
  const completedAssetSourcesRef = useRef<Set<string>>(new Set());
  const loadedDimensionsRef = useRef<Record<string, { width: number; height: number }>>({});

  // Download every scenario illustration and every role image before showing the chooser.
  // The same optimized image sizes are used later by the scenario and role screens.
  const preloadAssets = useMemo(() => {
    const assets = new Map<string, PreloadAsset>();
    const add = (src: string | undefined, width: number, height: number, sizes: string, quality: number) => {
      if (src && !assets.has(src)) assets.set(src, { src, width, height, sizes, quality });
    };

    add(siteBannerImage || "/brand-full.svg", 440, 248, "(max-width: 600px) min(264px, 69.6vw), 270px", 48);
    add(initialHiddenRoleBackgroundImage || "/fox-icon.svg?v=3", 360, 440, "330px", 45);

    Object.values(scenarioImages).forEach((src) => {
      add(src, 720, 480, "(max-width: 600px) calc(100vw - 56px), 720px", 45);
    });
    Object.values(roleImages).forEach((src) => {
      add(src, 360, 440, "330px", 52);
    });

    return Array.from(assets.values());
  }, [siteBannerImage, initialHiddenRoleBackgroundImage, scenarioImages, roleImages]);

  function markAssetFinished(src: string, dimensions?: { width: number; height: number }) {
    if (completedAssetSourcesRef.current.has(src)) return;
    completedAssetSourcesRef.current.add(src);

    if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
      loadedDimensionsRef.current[src] = dimensions;
    }

    const count = completedAssetSourcesRef.current.size;
    setAssetLoadCount(count);

    if (count >= preloadAssets.length) {
      try {
        window.sessionStorage.setItem(HOME_PRELOADED_ASSETS_KEY, JSON.stringify(loadedDimensionsRef.current));
      } catch {
        // The image cache still benefits this navigation even when session storage is unavailable.
      }
    }
  }

  const assetsReady = preloadAssets.length === 0 || assetLoadCount >= preloadAssets.length;
  const assetLoadPercent = preloadAssets.length
    ? Math.round((assetLoadCount / preloadAssets.length) * 100)
    : 100;

  if (!assetsReady) {
    return (
      <div className="app-shell asset-loading-screen">
        <div className="asset-preload-stash" aria-hidden="true">
          {preloadAssets.map((asset) => (
            <Image
              key={asset.src}
              src={asset.src}
              alt=""
              width={asset.width}
              height={asset.height}
              sizes={asset.sizes}
              quality={asset.quality}
              loading="eager"
              onLoad={(event) => markAssetFinished(asset.src, {
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })}
              onError={() => markAssetFinished(asset.src)}
            />
          ))}
        </div>
        <div className="asset-loading-panel" role="status" aria-live="polite">
          <span className="asset-loading-symbol" aria-hidden="true">◇</span>
          <p className="eyebrow">RUBAZI CLUB</p>
          <h1>در حال آماده‌سازی بازی</h1>
          <p>تصاویر سناریوها و همه نقش‌ها در حال بارگذاری هستند.</p>
          <div
            className="asset-loading-track"
            role="progressbar"
            aria-label="پیشرفت آماده‌سازی تصاویر"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={assetLoadPercent}
          >
            <span style={{ width: assetLoadPercent + "%" }} />
          </div>
          <small>{assetLoadCount} از {preloadAssets.length} تصویر آماده شد</small>
        </div>
      </div>
    );
  }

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
                <span className="scenario-card-foot">انتخاب سناریو</span>
              </Link>
            );
          })}
        </section>
      </main>
    </div>
  );
}
