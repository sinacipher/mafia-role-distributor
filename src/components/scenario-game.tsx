"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ClipboardList, Eye, EyeOff, LockKeyhole, Shield, Shuffle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createAssignments, secureShuffle, type Assignment, type Player } from "@/lib/distribution";
import { getRoleImageKey, getScenarioDeckOptions, TARGET_HANDOFF_KEY, type ScenarioConfig, type TargetHandoff } from "@/lib/scenarios";

type Screen = "start" | "reveal" | "choose-scenario" | "done";
type DistributionMode = "sequential" | "player-choice";

const LAST_DEAL_PREFIX = "naghshyar.last-deal.v1.";

function createDefaultPlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `player-${index + 1}`,
    name: "بازیکن",
  }));
}

function isTargetHandoff(value: unknown, scenarioId: string): value is TargetHandoff {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<TargetHandoff>;
  return item.scenarioId === scenarioId &&
    item.reservedRoleId === "godfather" &&
    Number.isInteger(item.reservedPlayerIndex) &&
    (item.reservedPlayerIndex ?? -1) >= 0 &&
    (item.reservedPlayerIndex ?? 10) <= 9;
}

export default function ScenarioGame({
  scenario,
  scenarios,
  roleImages,
  hiddenRoleBackgroundImage,
  siteBannerImage,
  scenarioImage,
}: {
  scenario: ScenarioConfig;
  scenarios: ScenarioConfig[];
  roleImages: Record<string, string>;
  hiddenRoleBackgroundImage?: string;
  siteBannerImage?: string;
  scenarioImage?: string;
}) {
  const router = useRouter();
  const deckOptions = getScenarioDeckOptions(scenario);
  const [selectedPlayerCount, setSelectedPlayerCount] = useState(scenario.deck.length);
  const [hydrated, setHydrated] = useState(false);
  const [handoff, setHandoff] = useState<TargetHandoff | null>(null);
  const [screen, setScreen] = useState<Screen>("start");
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealOrder, setRevealOrder] = useState<number[]>([]);
  const [roleVisible, setRoleVisible] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [distributionMode, setDistributionMode] = useState<DistributionMode>("sequential");
  const [cardOrder, setCardOrder] = useState<number[]>([]);
  const [pickedCardIndexes, setPickedCardIndexes] = useState<number[]>([]);
  const [activeCardIndex, setActiveCardIndex] = useState<number | null>(null);
  const [activePickerIndex, setActivePickerIndex] = useState<number | null>(null);
  const [shuffleConfirmOpen, setShuffleConfirmOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [error, setError] = useState("");

  const targetOptions = scenarios.filter((item) =>
    item.id !== "target" &&
    item.id !== "classic" &&
    item.id !== "mythic" &&
    item.id !== "dentist" &&
    item.enabled !== false &&
    item.deck.includes("godfather")
  );
  // A Target handoff represents the same ten players, so larger optional Bazpors decks are unavailable.
  const availableDeckOptions = handoff ? deckOptions.filter((option) => option.playerCount === 10) : deckOptions;
  const selectedDeckOption = availableDeckOptions.find((option) => option.playerCount === selectedPlayerCount) ?? availableDeckOptions[0] ?? deckOptions[0]!;

  useEffect(() => {
    setSelectedPlayerCount(scenario.deck.length);
  }, [scenario.id, scenario.deck.length]);

  useEffect(() => {
    // Prefetch destinations so Back and Target handoffs do not wait for a cold route.
    router.prefetch("/");
    for (const item of scenarios) {
      if (item.enabled !== false) router.prefetch("/scenario/" + item.id);
    }
    for (const url of [hiddenRoleBackgroundImage, siteBannerImage, scenarioImage]) {
      if (!url) continue;
      const image = new window.Image();
      image.decoding = "async";
      image.src = url;
    }
  }, [router, scenarios, hiddenRoleBackgroundImage, siteBannerImage, scenarioImage]);

  useEffect(() => {
    try {
      if (scenario.id === "target") {
        window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
        setHandoff(null);
      } else {
        const raw = window.sessionStorage.getItem(TARGET_HANDOFF_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (isTargetHandoff(parsed, scenario.id)) setHandoff(parsed);
          else window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
        }
      }
    } catch {
      window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
    }
    setHydrated(true);
  }, [scenario.id]);

  const currentPlayerIndex = distributionMode === "player-choice"
    ? activePickerIndex ?? undefined
    : revealOrder[currentIndex];
  const currentAssignment = distributionMode === "player-choice"
    ? activeCardIndex === null ? undefined : assignments?.[cardOrder[activeCardIndex]]
    : currentPlayerIndex === undefined ? undefined : assignments?.[currentPlayerIndex];
  const totalToReveal = assignments?.length ?? revealOrder.length;
  const completedCount = distributionMode === "player-choice"
    ? Math.min(totalToReveal, pickedCardIndexes.length + (roleVisible && activeCardIndex !== null ? 1 : 0))
    : Math.min(totalToReveal, currentIndex + (roleVisible ? 1 : 0));
  const progress = totalToReveal > 0 ? (completedCount / totalToReveal) * 100 : 0;
  const currentRoleImage = currentAssignment ? roleImages[getRoleImageKey(currentAssignment.role)] : undefined;
  const roleSummary = assignments
    ? Array.from(assignments.reduce((counts, assignment, playerIndex) => {
        const existing = counts.get(assignment.role.id);
        if (existing) {
          existing.playerNumbers.push(playerIndex + 1);
        } else {
          counts.set(assignment.role.id, { role: assignment.role, playerNumbers: [playerIndex + 1] });
        }
        return counts;
      }, new Map<string, { role: Assignment["role"]; playerNumbers: number[] }>()).values())
    : [];

  function returnHome() {
    window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
    router.push("/");
  }

  function startGame() {
    try {
      let previousRoleOrder: string[] | undefined;
      const previousRaw = window.localStorage.getItem(LAST_DEAL_PREFIX + scenario.id);
      if (previousRaw) {
        try {
          const parsed: unknown = JSON.parse(previousRaw);
          if (Array.isArray(parsed) && parsed.every((roleId) => typeof roleId === "string")) previousRoleOrder = parsed;
        } catch {
          window.localStorage.removeItem(LAST_DEAL_PREFIX + scenario.id);
        }
      }
      const selectedScenario = { ...scenario, deck: selectedDeckOption.deck };
      const nextAssignments = createAssignments(
        selectedScenario,
        createDefaultPlayers(selectedScenario.deck.length),
        scenario.id === "target" ? null : handoff,
        globalThis.crypto,
        previousRoleOrder,
      );

      // Start the deal immediately; warm role artwork in the background instead of blocking the tap.
      const imageUrls = new Set<string>();
      if (hiddenRoleBackgroundImage) imageUrls.add(hiddenRoleBackgroundImage);
      if (siteBannerImage) imageUrls.add(siteBannerImage);
      for (const assignment of nextAssignments) {
        const imageUrl = roleImages[getRoleImageKey(assignment.role)];
        if (imageUrl) imageUrls.add(imageUrl);
      }
      for (const url of imageUrls) {
        const image = new window.Image();
        image.decoding = "async";
        image.src = url;
      }

      window.localStorage.setItem(
        LAST_DEAL_PREFIX + scenario.id,
        JSON.stringify(nextAssignments.map((assignment) => assignment.role.id)),
      );
      setAssignments(nextAssignments);
      setRevealOrder(secureShuffle(Array.from({ length: nextAssignments.length }, (_, index) => index)));
      setCardOrder(secureShuffle(Array.from({ length: nextAssignments.length }, (_, index) => index)));
      setPickedCardIndexes([]);
      setSummaryOpen(false);
      setActiveCardIndex(null);
      setActivePickerIndex(null);
      setCurrentIndex(0);
      setRoleVisible(false);
      setImagesLoading(false);
      setError("");
      setScreen("reveal");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "توزیع نقش انجام نشد.");
      setImagesLoading(false);
    }
  }

  function chooseRoleCard(cardIndex: number) {
    if (
      distributionMode !== "player-choice" ||
      activeCardIndex !== null ||
      pickedCardIndexes.includes(cardIndex) ||
      cardOrder[cardIndex] === undefined
    ) return;

    setActiveCardIndex(cardIndex);
    setActivePickerIndex(pickedCardIndexes.length);
    setRoleVisible(true);
  }

  function hideAndContinue() {
    if (distributionMode === "player-choice") {
      if (activeCardIndex === null || activePickerIndex === null || !currentAssignment) return;

      const selectedCardIndex = activeCardIndex;
      setRoleVisible(false);
      setPickedCardIndexes((current) =>
        current.includes(selectedCardIndex) ? current : [...current, selectedCardIndex],
      );

      if (scenario.id === "target" && currentAssignment.role.id === "godfather") {
        setScreen("choose-scenario");
        return;
      }
      if (pickedCardIndexes.length + 1 >= totalToReveal) {
        setScreen("done");
        return;
      }

      setActiveCardIndex(null);
      setActivePickerIndex(null);
      return;
    }

    setRoleVisible(false);
    if (scenario.id === "target" && currentAssignment?.role.id === "godfather") {
      setScreen("choose-scenario");
      return;
    }
    if (currentIndex === totalToReveal - 1) {
      setScreen("done");
      return;
    }
    setCurrentIndex((index) => index + 1);
  }

  function chooseTargetScenario(scenarioId: string) {
    if (currentPlayerIndex === undefined) return;
    const nextHandoff: TargetHandoff = {
      scenarioId,
      reservedPlayerIndex: currentPlayerIndex,
      reservedRoleId: "godfather",
    };
    window.sessionStorage.setItem(TARGET_HANDOFF_KEY, JSON.stringify(nextHandoff));
    router.push("/scenario/" + scenarioId);
  }

  function restart() {
    if (handoff) {
      window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
      router.push("/scenario/target");
      return;
    }
    setAssignments(null);
    setCurrentIndex(0);
    setCardOrder([]);
    setPickedCardIndexes([]);
    setActiveCardIndex(null);
    setActivePickerIndex(null);
    setRoleVisible(false);
    setShuffleConfirmOpen(false);
    setSummaryOpen(false);
    setError("");
    setScreen("start");
  }

  if (!hydrated) {
    return <div className="app-shell"><div className="loading-state">در حال آماده‌سازی…</div></div>;
  }

  return (
    <div className="app-shell">
      <motion.header
        className={`topbar topbar-with-back ${screen === "reveal" || screen === "done" ? "topbar-with-shuffle" : ""}`}
        initial={{ opacity: 0, y: -18, filter: "blur(7px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ type: "spring", stiffness: 125, damping: 22, mass: .9 }}
      >
        <button className="brand" onClick={returnHome} aria-label="بازگشت به RB Rubazi club">
          <img className="brand-full-logo" src={siteBannerImage || "/brand-full.svg"} alt="روبازی کلاب" fetchPriority="high" decoding="async" />
        </button>
        {screen === "reveal" && assignments && (
          <button
            type="button"
            className="text-button shuffle-again-button"
            onClick={() => setShuffleConfirmOpen(true)}
            disabled={imagesLoading}
          >
            <Shuffle size={16} /> <span>بُر زدن دوباره</span>
          </button>
        )}
        {screen === "done" && assignments && (
          <button
            type="button"
            className="text-button shuffle-again-button role-summary-button"
            onClick={() => setSummaryOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={summaryOpen}
          >
            <ClipboardList size={16} /> <span>خلاصه نقش‌ها</span>
          </button>
        )}
        <button className="text-button" onClick={returnHome}>بازگشت</button>
      </motion.header>

      <main className="game-main">
        <AnimatePresence mode="wait">
          {screen === "start" && (
            <motion.section
              key="start"
              className="game-start-panel scenario-setup-panel"
              style={scenarioImage ? {
                backgroundImage: `linear-gradient(145deg, rgba(8,9,12,.88), rgba(8,9,12,.76)), url("${scenarioImage}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              } : undefined}
              initial={{ opacity: 0, y: 26, scale: .97, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -20, scale: .985, filter: "blur(6px)" }}
              transition={{ duration: .72, ease: [.22, 1, .36, 1] }}
            >
              <p className="eyebrow">{scenario.nameEn.toUpperCase()}</p>
              <h1>{scenario.nameFa}</h1>
              {handoff && <div className="handoff-note"><LockKeyhole size={16} /><span>پدرخوانده برای بازیکن {handoff.reservedPlayerIndex + 1} نمایش داده شده است.</span></div>}
              {availableDeckOptions.length > 1 && (
                <div className="player-count-selector" aria-label="تعداد بازیکنان">
                  <p>تعداد بازیکنان</p>
                  <div className="player-count-options">
                    {availableDeckOptions.map((option) => (
                      <button
                        key={option.playerCount}
                        type="button"
                        className={`player-count-option ${selectedDeckOption.playerCount === option.playerCount ? "selected" : ""}`}
                        onClick={() => setSelectedPlayerCount(option.playerCount)}
                        aria-pressed={selectedDeckOption.playerCount === option.playerCount}
                      >
                        <strong>{option.playerCount} بازیکن</strong>
                        <span>{option.detail}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <motion.div
                className="distribution-mode-selector"
                layout
                style={scenarioImage ? {
                  backgroundImage: `linear-gradient(145deg, rgba(8,9,12,.82), rgba(8,9,12,.76)), url("${scenarioImage}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                } : undefined}
                transition={{ layout: { type: "spring", stiffness: 150, damping: 24, mass: .85 } }}
              >
                <p>روش پخش نقش‌ها</p>
                <div className="distribution-mode-options">
                  <motion.button
                    type="button"
                    layout
                    className={`distribution-mode-option ${distributionMode === "sequential" ? "selected" : ""}`}
                    onClick={() => setDistributionMode("sequential")}
                    aria-pressed={distributionMode === "sequential"}
                    whileHover={{ y: -4, scale: 1.012 }}
                    whileTap={{ scale: .985 }}
                    transition={{ type: "spring", stiffness: 210, damping: 24, mass: .75 }}
                  >
                    {distributionMode === "sequential" && (
                      <motion.span layoutId="mode-choice-waterline" className="mode-choice-waterline" transition={{ type: "spring", stiffness: 190, damping: 25 }} />
                    )}
                    <strong>نمایش ردیفی</strong>
                    <span>نمایش یک نقش در هر مرحله؛ روش فعلی.</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    layout
                    className={`distribution-mode-option ${distributionMode === "player-choice" ? "selected" : ""}`}
                    onClick={() => setDistributionMode("player-choice")}
                    aria-pressed={distributionMode === "player-choice"}
                    whileHover={{ y: -4, scale: 1.012 }}
                    whileTap={{ scale: .985 }}
                    transition={{ type: "spring", stiffness: 210, damping: 24, mass: .75 }}
                  >
                    {distributionMode === "player-choice" && (
                      <motion.span layoutId="mode-choice-waterline" className="mode-choice-waterline" transition={{ type: "spring", stiffness: 190, damping: 25 }} />
                    )}
                    <strong>با انتخاب بازیکن</strong>
                    <span>همه کارت‌ها دیده می‌شوند و هر بازیکن یکی را انتخاب می‌کند.</span>
                  </motion.button>
                </div>
              </motion.div>
              {error && <p className="inline-error">{error}</p>}
              <button className="primary-button full-button start-distribution-button" onClick={startGame} disabled={imagesLoading}>
                {imagesLoading ? "در حال آماده‌سازی تصاویر…" : "پخش نقش‌ها"} <ArrowRight size={17} />
              </button>
            </motion.section>
          )}

          {screen === "reveal" && distributionMode === "sequential" && currentAssignment && currentPlayerIndex !== undefined && (
            <motion.section key={`reveal-${currentPlayerIndex}`} className="reveal-section" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="progress-header"><span>پخش نقش‌ها</span><strong>{completedCount} / {totalToReveal}</strong></div>
              <div className="progress-track"><motion.div className="progress-fill" animate={{ width: `${progress}%` }} transition={{ duration: 0.3 }} /></div>
              <AnimatePresence mode="wait">
                {roleVisible ? (
                  <motion.button
                    type="button"
                    key="role"
                    className="role-card-tap-target revealed-role"
                    onClick={hideAndContinue}
                    aria-label={scenario.id === "target" && currentAssignment.role.id === "godfather" ? "پنهان کردن نقش و انتخاب سناریو" : currentIndex === totalToReveal - 1 ? "پنهان کردن نقش و پایان" : "پنهان کردن نقش و رفتن به نفر بعد"}
                    initial={{ opacity: 0, rotateY: 90, scale: 0.95 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ opacity: 0, rotateY: -85 }}
                    transition={{ duration: 0.48 }}
                  >
                    <div className="reveal-role-image-frame">
                      {currentRoleImage ? (
                        <img className="role-portrait" src={currentRoleImage} alt={currentAssignment.role.nameFa} fetchPriority="high" decoding="async" />
                      ) : (
                        <span className="role-card-emblem"><Eye size={30} strokeWidth={1.5} /></span>
                      )}
                    </div>
                    <div className="revealed-role-details">
                      <strong>{currentAssignment.role.nameFa}</strong>
                      <span className={`team-pill ${currentAssignment.role.team === "mafia" ? "mafia-pill" : currentAssignment.role.team === "independent" ? "independent-pill" : "citizen-pill"}`}>
                        {currentAssignment.role.team === "mafia" ? "مافیا" : currentAssignment.role.team === "independent" ? "مستقل" : "شهروند"}
                      </span>
                    </div>
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    key="hidden"
                    className="hidden-role-card role-card-tap-target"
                    onClick={() => setRoleVisible(true)}
                    aria-label="نمایش نقش بازیکن"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <img className="hidden-role-portrait" src={hiddenRoleBackgroundImage || "/fox-icon.svg?v=3"} alt="پس‌زمینه کارت نقش" fetchPriority="high" decoding="async" />
                    <div className="hidden-role-copy">
                      <strong>نقش آماده است</strong>
                      <span>بازیکن {currentPlayerIndex + 1} نمایش را انتخاب کند.</span>
                    </div>
                  </motion.button>
                )}
              </AnimatePresence>
              {!roleVisible ? (
                <button className="primary-button full-button reveal-action" onClick={() => setRoleVisible(true)}>نمایش نقش <Eye size={16} /></button>
              ) : (
                <button className="secondary-button full-button reveal-action" onClick={hideAndContinue}>
                  <EyeOff size={16} /> {scenario.id === "target" && currentAssignment.role.id === "godfather" ? "پنهان کردن و انتخاب سناریو" : currentIndex === totalToReveal - 1 ? "پنهان کردن و پایان" : "پنهان کردن و نفر بعد"}
                </button>
              )}
            </motion.section>
          )}

          {screen === "reveal" && distributionMode === "player-choice" && assignments && (
            <motion.section
              key="player-choice"
              className="reveal-section pick-deck-section"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="progress-header">
                <span>انتخاب کارت توسط بازیکنان</span>
                <strong>{completedCount} / {totalToReveal}</strong>
              </div>
              <div className="progress-track">
                <motion.div className="progress-fill" animate={{ width: `${progress}%` }} transition={{ duration: 0.3 }} />
              </div>
              <p className="pick-deck-hint">
                {roleVisible
                  ? "برای بازگشت به مجموعه کارت‌ها، روی تصویر نقش یا دکمه زیر بزنید."
                  : `بازیکن ${pickedCardIndexes.length + 1} از میان کارت‌های باقی‌مانده یک کارت را انتخاب کند.`}
              </p>

              {roleVisible && currentAssignment && activeCardIndex !== null && (
                <motion.div
                  className="pick-role-reveal"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <motion.button
                    type="button"
                    className="role-card-tap-target revealed-role"
                    onClick={hideAndContinue}
                    aria-label="پنهان کردن نقش و ادامه انتخاب"
                    initial={{ opacity: 0, rotateY: 90, scale: 0.95 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ opacity: 0, rotateY: -85 }}
                    transition={{ duration: 0.48 }}
                  >
                    <div className="reveal-role-image-frame">
                      {currentRoleImage ? (
                        <img className="role-portrait" src={currentRoleImage} alt={currentAssignment.role.nameFa} fetchPriority="high" decoding="async" />
                      ) : (
                        <span className="role-card-emblem"><Eye size={30} strokeWidth={1.5} /></span>
                      )}
                    </div>
                    <div className="revealed-role-details">
                      <strong>{currentAssignment.role.nameFa}</strong>
                      <span className={`team-pill ${currentAssignment.role.team === "mafia" ? "mafia-pill" : currentAssignment.role.team === "independent" ? "independent-pill" : "citizen-pill"}`}>
                        {currentAssignment.role.team === "mafia" ? "مافیا" : currentAssignment.role.team === "independent" ? "مستقل" : "شهروند"}
                      </span>
                    </div>
                  </motion.button>
                  <button className="secondary-button full-button reveal-action" onClick={hideAndContinue}>
                    <EyeOff size={16} /> {scenario.id === "target" && currentAssignment.role.id === "godfather" ? "پنهان کردن و انتخاب سناریو" : "پنهان کردن نقش و ادامه"}
                  </button>
                </motion.div>
              )}

              {!roleVisible && (
                <div className="pick-card-grid">
                  {cardOrder.map((assignmentIndex, cardIndex) => {
                  const isPicked = pickedCardIndexes.includes(cardIndex);
                  const isActive = activeCardIndex === cardIndex && roleVisible;
                  return (
                    <motion.button
                      key={`pick-card-${cardIndex}`}
                      type="button"
                      className={`pick-role-card ${isPicked ? "picked" : isActive ? "active" : ""}`}
                      layout
                      initial={{ opacity: 0, y: 18, scale: .88, filter: "blur(5px)" }}
                      animate={{ opacity: isPicked ? .48 : 1, y: 0, scale: 1, filter: isPicked ? "grayscale(.8)" : "blur(0px)" }}
                      exit={{ opacity: 0, scale: .82, y: -12, filter: "blur(7px)" }}
                      transition={{ delay: cardIndex * .025, duration: .62, ease: [.22, 1, .36, 1] }}
                      whileHover={isPicked ? undefined : { y: -6, scale: 1.025 }}
                      whileTap={isPicked ? undefined : { scale: .96 }}
                      onClick={() => chooseRoleCard(cardIndex)}
                      disabled={isPicked || activeCardIndex !== null || imagesLoading}
                      aria-label={isPicked
                        ? `کارت ${cardIndex + 1} قبلاً انتخاب شده است`
                        : isActive
                          ? "کارت انتخاب شده"
                          : `بازیکن ${pickedCardIndexes.length + 1} کارت ${cardIndex + 1} را انتخاب کند`}
                    >
                      {isPicked || isActive ? (
                        <span className="pick-card-status">{isPicked ? "انتخاب شد" : "در حال نمایش"}</span>
                      ) : (
                        <>
                          <img
                            src={hiddenRoleBackgroundImage || "/fox-icon.svg?v=3"}
                            alt=""
                            loading="eager"
                            decoding="async"
                          />
                          <span>انتخاب کارت</span>
                        </>
                      )}
                    </motion.button>
                  );
                  })}
                </div>
              )}
            </motion.section>
          )}

          {screen === "choose-scenario" && (
            <motion.section key="choose-scenario" className="flow-panel done-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <span className="done-mark"><Shield size={24} /></span>
              <p className="eyebrow">TARGET · NEXT SCENARIO</p>
              <h1>سناریوی بازی را انتخاب کنید</h1>
              <p className="handoff-note">پدرخوانده برای بازیکن {currentPlayerIndex === undefined ? "" : currentPlayerIndex + 1} مشخص شد و در سناریوی بعدی نیز همین بازیکن نقش رهبر مافیا را خواهد داشت.</p>
              <div className="scenario-choice-list">
                {targetOptions.map((option) => (
                  <button className="primary-button full-button" key={option.id} onClick={() => chooseTargetScenario(option.id)}>
                    {option.nameFa} <ArrowRight size={17} />
                  </button>
                ))}
                {targetOptions.length === 0 && <p className="inline-error">سناریوی فعالی با نقش گادفادر برای انتقال وجود ندارد.</p>}
              </div>
            </motion.section>
          )}

          {screen === "done" && (
            <motion.section key="done" className="flow-panel done-panel" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
              <span className="done-mark"><Shield size={24} /></span>
              <h1>پخش نقش‌ها تمام شد</h1>
              <button className="primary-button full-button" onClick={returnHome}>بازگشت به سناریوها <ArrowRight size={16} /></button>
              <button className="secondary-button full-button" onClick={restart}>{handoff ? "شروع دوباره تارگت" : "پخش دوباره"}</button>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {shuffleConfirmOpen && (
          <motion.div
            className="shuffle-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.section
              className="shuffle-confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="shuffle-confirm-title"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
            >
              <p className="eyebrow">NEW DEAL</p>
              <h2 id="shuffle-confirm-title">بُر زدن دوباره؟</h2>
              <p>تمام نقش‌های این دست از ابتدا با ترکیب تازه پخش می‌شوند. نقش‌هایی که قبلاً دیده شده‌اند نیز تغییر می‌کنند.</p>
              <div className="shuffle-confirm-actions">
                <button className="secondary-button" type="button" onClick={() => setShuffleConfirmOpen(false)}>
                  انصراف
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => {
                    setShuffleConfirmOpen(false);
                    void startGame();
                  }}
                  disabled={imagesLoading}
                >
                  <Shuffle size={15} /> بُر زدن دوباره
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {summaryOpen && screen === "done" && assignments && (
          <motion.div
            className="shuffle-confirm-backdrop role-summary-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.section
              className="shuffle-confirm-dialog role-summary-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="role-summary-title"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
            >
              <div className="role-summary-heading">
                <div>
                  <p className="eyebrow">DEAL SUMMARY</p>
                  <h2 id="role-summary-title">خلاصه نقش‌های پخش‌شده</h2>
                  <p>تعداد هر نقش در ترکیب نهایی این دست</p>
                </div>
                <button
                  type="button"
                  className="role-summary-close"
                  onClick={() => setSummaryOpen(false)}
                  aria-label="بستن خلاصه نقش‌ها"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="role-summary-list">
                {roleSummary.map(({ role, count }) => (
                  <div className="role-summary-row" key={role.id}>
                    <div className="role-summary-name">
                      <strong>{role.nameFa}</strong>
                      <span className={`team-pill ${role.team === "mafia" ? "mafia-pill" : role.team === "independent" ? "independent-pill" : "citizen-pill"}`}>
                        {role.team === "mafia" ? "مافیا" : role.team === "independent" ? "مستقل" : "شهروند"}
                      </span>
                    </div>
                    <div className="role-summary-position-list" aria-label={`شماره بازیکنان: ${playerNumbers.join("، ")}`}>
                      <small>شماره</small>
                      {playerNumbers.map((number) => <span key={number}>{number}</span>)}
                    </div>
                    <span className="role-summary-count">
                      <strong>{playerNumbers.length}</strong>
                      <small>کارت</small>
                    </span>
                  </div>
                ))}
              </div>

              <div className="role-summary-total">
                <span>مجموع کارت‌ها</span>
                <strong>{assignments.length}</strong>
              </div>
              <button
                type="button"
                className="secondary-button full-button"
                onClick={() => setSummaryOpen(false)}
              >
                بستن
              </button>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}