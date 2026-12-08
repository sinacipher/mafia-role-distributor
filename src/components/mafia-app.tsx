"use client";

import { motion } from "framer-motion";
import { ArrowUpLeft, Crown, Crosshair, Fingerprint, Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { SCENARIOS } from "@/lib/scenarios";

const marks = [Fingerprint, Shield, Crosshair, Crown, Shield];

export default function MafiaApp() {
  const router = useRouter();

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="نقش‌یار">
          <span className="brand-mark"><Shield size={19} strokeWidth={1.8} /></span>
          <span className="brand-copy">
            <strong>نقش‌یار</strong>
            <small>پخش نقش مافیا</small>
          </span>
        </a>
      </header>

      <motion.main
        className="home-main"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: "easeOut" }}
      >
        <section className="home-heading">
          <p className="eyebrow">NAGHSHYAR</p>
          <h1>انتخاب سناریو</h1>
          <p>سناریوی بازی را انتخاب کنید.</p>
        </section>

        <section className="scenario-grid" aria-label="سناریوها">
          {SCENARIOS.map((scenario, index) => {
            const Mark = marks[index] ?? Shield;
            const target = scenario.id === "target";
            return (
              <motion.button
                key={scenario.id}
                type="button"
                className={`scenario-card ${target ? "scenario-card-target" : ""}`}
                onClick={() => router.push(target ? "/target" : `/scenario/${scenario.id}`)}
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
