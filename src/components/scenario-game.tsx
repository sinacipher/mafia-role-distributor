"use client";

import Image from "next/image";
import { ArrowRight, CheckCircle2, ClipboardList, Eye, EyeOff, LockKeyhole, Shield, Shuffle, Volume2, VolumeX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createAssignments, createAssignmentsFromRoleOrder, secureShuffle, validateRoleOrder, type Assignment, type Player } from "@/lib/distribution";
import { getRoleImageKey, getScenarioDeckOptions, TARGET_HANDOFF_KEY, type GameExperienceConfig, type ScenarioConfig, type TargetHandoff } from "@/lib/scenarios";

type Screen = "start" | "reveal" | "choose-scenario" | "done";
type DistributionMode = "sequential" | "player-choice";

const LAST_DEAL_PREFIX = "naghshyar.last-deal.v1.";
const HOME_PRELOADED_ASSETS_KEY = "rb.preloaded-assets.v1";
const GAME_STATE_KEY_PREFIX = "rb.game-state.v2.";
const DURABLE_GAME_STATE_KEY_PREFIX = "rb.game-recovery.v1.";
const RECOVERY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SOUND_PREFERENCE_KEY_PREFIX = "rb.game-sound.v1.";
const LEGACY_NEGOTIATOR_GAME_KEY = "rb.negotiator-phase3-game.v1";
const LEGACY_NEGOTIATOR_SOUND_KEY = "rb.negotiator-phase3-sound.v1";

type SavedGame = {
  version: 1 | 2;
  savedAt?: number;
  screen?: "reveal" | "choose-scenario";
  scenarioId: string;
  roleIds: string[];
  distributionMode: DistributionMode;
  revealOrder: number[];
  currentIndex: number;
  cardOrder: number[];
  pickedCardIndexes: number[];
  activeCardIndex?: number | null;
  activePickerIndex?: number | null;
  dealId: string;
};

function isIndexPermutation(value: unknown, length: number): value is number[] {
  return Array.isArray(value) &&
    value.length === length &&
    value.every((item) => Number.isInteger(item) && item >= 0 && item < length) &&
    new Set(value).size === length;
}

function isSavedGame(value: unknown, scenario: ScenarioConfig): value is SavedGame {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const saved = value as Record<string, unknown>;
  if (
    (saved.version !== 1 && saved.version !== 2) ||
    saved.scenarioId !== scenario.id ||
    !Array.isArray(saved.roleIds)
  ) return false;

  if (saved.version === 2) {
    if (
      typeof saved.savedAt !== "number" ||
      !Number.isFinite(saved.savedAt) ||
      saved.savedAt > Date.now() + 60_000 ||
      Date.now() - saved.savedAt > RECOVERY_TTL_MS
    ) return false;
  }

  const savedScreen = saved.screen === undefined ? "reveal" : saved.screen;
  if (savedScreen !== "reveal" && savedScreen !== "choose-scenario") return false;

  // Bazpors supports multiple deck sizes; validate against the exact saved deck size.
  const roleIds = saved.roleIds as unknown[];
  const count = roleIds.length;
  const expectedDeck = getScenarioDeckOptions(scenario).find((option) => option.playerCount === count)?.deck;
  if (
    !expectedDeck ||
    !roleIds.every((id) => typeof id === "string" && scenario.roles.some((role) => role.id === id)) ||
    (saved.distributionMode !== "sequential" && saved.distributionMode !== "player-choice") ||
    !isIndexPermutation(saved.revealOrder, count) ||
    !Number.isInteger(saved.currentIndex) ||
    (saved.currentIndex as number) < 0 ||
    (saved.currentIndex as number) >= count ||
    !isIndexPermutation(saved.cardOrder, count) ||
    !Array.isArray(saved.pickedCardIndexes) ||
    !saved.pickedCardIndexes.every((index) => Number.isInteger(index) && (index as number) >= 0 && (index as number) < count) ||
    new Set(saved.pickedCardIndexes).size !== saved.pickedCardIndexes.length ||
    saved.pickedCardIndexes.length >= count ||
    (saved.distributionMode === "sequential" && saved.pickedCardIndexes.length !== 0) ||
    typeof saved.dealId !== "string" ||
    saved.dealId.length < 8 ||
    saved.dealId.length > 100
  ) return false;

  const expected = new Map<string, number>();
  const actual = new Map<string, number>();
  expectedDeck.forEach((id) => expected.set(id, (expected.get(id) ?? 0) + 1));
  (roleIds as string[]).forEach((id) => actual.set(id, (actual.get(id) ?? 0) + 1));
  if (
    expected.size !== actual.size ||
    Array.from(expected.entries()).some(([id, amount]) => actual.get(id) !== amount)
  ) return false;

  if (savedScreen === "choose-scenario") {
    if (scenario.id !== "target") return false;
    if (saved.distributionMode === "sequential") {
      const assignmentIndex = (saved.revealOrder as number[])[saved.currentIndex as number];
      if ((roleIds as string[])[assignmentIndex] !== "godfather") return false;
    } else {
      const activeCardIndex = saved.activeCardIndex;
      const activePickerIndex = saved.activePickerIndex;
      if (
        typeof activeCardIndex !== "number" ||
        !Number.isInteger(activeCardIndex) ||
        activeCardIndex < 0 ||
        (activeCardIndex as number) >= count ||
        typeof activePickerIndex !== "number" ||
        !Number.isInteger(activePickerIndex) ||
        activePickerIndex < 0 ||
        (activePickerIndex as number) >= count ||
        !(saved.pickedCardIndexes as number[]).includes(activeCardIndex as number)
      ) return false;
      const assignmentIndex = (saved.cardOrder as number[])[activeCardIndex as number];
      if ((roleIds as string[])[assignmentIndex] !== "godfather") return false;
    }
  }

  return true;
}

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
  experience,
}: {
  scenario: ScenarioConfig;
  scenarios: ScenarioConfig[];
  roleImages: Record<string, string>;
  hiddenRoleBackgroundImage?: string;
  siteBannerImage?: string;
  scenarioImage?: string;
  experience?: GameExperienceConfig;
}) {
  const router = useRouter();
  const gameStorageKey = GAME_STATE_KEY_PREFIX + scenario.id;
  const durableGameStorageKey = DURABLE_GAME_STATE_KEY_PREFIX + scenario.id;
  const soundPreferenceKey = SOUND_PREFERENCE_KEY_PREFIX + scenario.id;
  const phase4Active = experience
    ? experience.phase4ScenarioIds.includes(scenario.id)
    : true;
  const gameTheme = experience?.theme ?? "obsidian";
  const deckOptions = getScenarioDeckOptions(scenario);
  const [selectedPlayerCount, setSelectedPlayerCount] = useState(scenario.deck.length);
  const [assetLoadCount, setAssetLoadCount] = useState(0);
  const [readyScenarioId, setReadyScenarioId] = useState<string | null>(null);
  const [imageAspectRatios, setImageAspectRatios] = useState<Record<string, number>>({});
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const loadedAssetSourcesRef = useRef<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);
  const [handoff, setHandoff] = useState<TargetHandoff | null>(null);
  const [screen, setScreen] = useState<Screen>("start");
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealOrder, setRevealOrder] = useState<number[]>([]);
  const [roleVisible, setRoleVisible] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [isDistributing, setIsDistributing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [distributionMode, setDistributionMode] = useState<DistributionMode>("sequential");
  const [cardOrder, setCardOrder] = useState<number[]>([]);
  const [pickedCardIndexes, setPickedCardIndexes] = useState<number[]>([]);
  const [activeCardIndex, setActiveCardIndex] = useState<number | null>(null);
  const [activePickerIndex, setActivePickerIndex] = useState<number | null>(null);
  const [shuffleConfirmOpen, setShuffleConfirmOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [error, setError] = useState("");
  const [historySaving, setHistorySaving] = useState(false);
  const [historySaved, setHistorySaved] = useState(false);
  const historyDealIdRef = useRef<string | null>(null);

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
  const selectedDeckOption = availableDeckOptions.find((option) => option.playerCount === selectedPlayerCount) ?? availableDeckOptions[0] ?? deckOptions[0]!

  // Preload every role artwork available in this scenario before displaying the setup.
  const assetPreloadSources = useMemo(() => {
    const assets = new Map<string, { src: string; width: number; height: number; sizes: string; quality: number }>();
    const add = (src: string | undefined, width: number, height: number, sizes: string, quality: number) => {
      if (src && !assets.has(src)) assets.set(src, { src, width, height, sizes, quality });
    };

    add(scenarioImage, 720, 480, "(max-width: 600px) calc(100vw - 56px), 720px", 45);
    add(siteBannerImage || "/brand-full.svg", 440, 248, "(max-width: 600px) 264px, 270px", 48);
    add(hiddenRoleBackgroundImage || "/fox-icon.svg?v=3", 360, 440, "330px", 45);
    scenario.roles.forEach((role) => {
      add(roleImages[getRoleImageKey(role)], 360, 440, "330px", 52);
    });

    return Array.from(assets.values());
  }, [scenario.roles, roleImages, scenarioImage, siteBannerImage, hiddenRoleBackgroundImage]);

  useEffect(() => {
    let homeCache: Record<string, { width: number; height: number }> = {};
    try {
      const raw = window.sessionStorage.getItem(HOME_PRELOADED_ASSETS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          homeCache = parsed as Record<string, { width: number; height: number }>;
        }
      }
    } catch {
      homeCache = {};
    }

    const cachedAssets = assetPreloadSources.filter((asset) => {
      const dimensions = homeCache[asset.src];
      return Boolean(dimensions && dimensions.width > 0 && dimensions.height > 0);
    });
    const cachedSources = new Set(cachedAssets.map((asset) => asset.src));
    loadedAssetSourcesRef.current = cachedSources;

    const ratios: Record<string, number> = {};
    cachedAssets.forEach((asset) => {
      const dimensions = homeCache[asset.src];
      if (dimensions) ratios[asset.src] = dimensions.width / dimensions.height;
    });
    setImageAspectRatios(ratios);
    setAssetLoadCount(cachedSources.size);
    setReadyScenarioId(cachedSources.size >= assetPreloadSources.length ? scenario.id : null);
  }, [scenario.id, assetPreloadSources]);

  function markAssetPreloaded(src: string, naturalWidth?: number, naturalHeight?: number) {
    if (loadedAssetSourcesRef.current.has(src)) return;
    loadedAssetSourcesRef.current.add(src);

    if (naturalWidth && naturalHeight && naturalWidth > 0 && naturalHeight > 0) {
      setImageAspectRatios((current) => ({ ...current, [src]: naturalWidth / naturalHeight }));
    }

    const count = loadedAssetSourcesRef.current.size;
    setAssetLoadCount(count);
    if (count >= assetPreloadSources.length) setReadyScenarioId(scenario.id);
  }

  const assetsReady = readyScenarioId === scenario.id;
  const assetLoadPercent = assetPreloadSources.length
    ? Math.round((assetLoadCount / assetPreloadSources.length) * 100)
    : 100;
;

  useEffect(() => {
    const updateViewport = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    setSelectedPlayerCount(scenario.deck.length);
  }, [scenario.id, scenario.deck.length]);

  useEffect(() => {
    // Keep the return route warm without downloading every scenario and image.
    router.prefetch("/");
  }, [router]);

  useEffect(() => {
    try {
      if (scenario.id === "target") {
        window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
        window.localStorage.removeItem(TARGET_HANDOFF_KEY);
        setHandoff(null);
      } else {
        const handoffCandidates = [
          window.sessionStorage.getItem(TARGET_HANDOFF_KEY),
          window.localStorage.getItem(TARGET_HANDOFF_KEY),
        ];
        let restoredHandoff: TargetHandoff | null = null;
        for (const raw of handoffCandidates) {
          if (!raw) continue;
          try {
            const parsed: unknown = JSON.parse(raw);
            if (isTargetHandoff(parsed, scenario.id)) {
              restoredHandoff = parsed;
              break;
            }
          } catch {
            // Try the other storage location before discarding the handoff.
          }
        }
        if (restoredHandoff) {
          setHandoff(restoredHandoff);
        } else {
          window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
          window.localStorage.removeItem(TARGET_HANDOFF_KEY);
        }
      }
    } catch {
      try {
        window.sessionStorage.removeItem(TARGET_HANDOFF_KEY);
      } catch {
        /* Storage may be blocked; a new game remains available. */
      }
    }
    setHydrated(true);
  }, [scenario.id]);

  /* Restore the current deal from tab storage first, then durable device storage. */
  useEffect(() => {
    const candidates: Array<{ kind: "session" | "local"; key: string }> = [
      { kind: "session", key: gameStorageKey },
      { kind: "local", key: durableGameStorageKey },
      ...(scenario.id === "negotiator"
        ? [{ kind: "session" as const, key: LEGACY_NEGOTIATOR_GAME_KEY }]
        : []),
    ];

    let restored: SavedGame | null = null;
    for (const candidate of candidates) {
      try {
        const storage = candidate.kind === "session" ? window.sessionStorage : window.localStorage;
        const raw = storage.getItem(candidate.key);
        if (!raw) continue;
        const parsed: unknown = JSON.parse(raw);
        if (isSavedGame(parsed, scenario)) {
          restored = parsed;
          break;
        }
        storage.removeItem(candidate.key);
      } catch {
        // A blocked storage area must not prevent checking the other one.
      }
    }

    if (!restored) return;

    try {
      const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
      const restoredAssignments: Assignment[] = restored.roleIds.map((roleId, index) => ({
        playerId: `player-${index + 1}`,
        playerName: "بازیکن",
        role: rolesById.get(roleId)!,
      }));
      const restoredScreen = restored.screen ?? "reveal";

      setSelectedPlayerCount(restoredAssignments.length);
      setAssignments(restoredAssignments);
      setDistributionMode(restored.distributionMode);
      setRevealOrder(restored.revealOrder);
      setCurrentIndex(restored.currentIndex);
      setCardOrder(restored.cardOrder);
      setPickedCardIndexes(restored.pickedCardIndexes);
      setActiveCardIndex(restoredScreen === "choose-scenario" ? restored.activeCardIndex ?? null : null);
      setActivePickerIndex(restoredScreen === "choose-scenario" ? restored.activePickerIndex ?? null : null);
      // Never restore a visible role face after a reload or browser restart.
      setRoleVisible(false);
      setScreen(restoredScreen);
      historyDealIdRef.current = restored.dealId;
      if (scenario.id === "negotiator") {
        try { window.sessionStorage.removeItem(LEGACY_NEGOTIATOR_GAME_KEY); } catch { /* Ignore legacy cleanup failures. */ }
      }
    } catch {
      try {
        window.sessionStorage.removeItem(gameStorageKey);
        window.localStorage.removeItem(durableGameStorageKey);
      } catch {
        /* A fresh deal is still available if storage cannot be cleared. */
      }
    }
  }, [scenario.id, scenario, gameStorageKey, durableGameStorageKey]);

  /* Persist every recoverable step to both the current tab and durable storage. */
  useEffect(() => {
    if (!hydrated) return;
    const recoverable = screen === "reveal" || screen === "choose-scenario";
    if (!recoverable || !assignments || !historyDealIdRef.current) {
      try { window.sessionStorage.removeItem(gameStorageKey); } catch { /* Storage is optional. */ }
      try { window.localStorage.removeItem(durableGameStorageKey); } catch { /* Storage is optional. */ }
      return;
    }

    const saved: SavedGame = {
      version: 2,
      savedAt: Date.now(),
      screen,
      scenarioId: scenario.id,
      roleIds: assignments.map((assignment) => assignment.role.id),
      distributionMode,
      revealOrder,
      currentIndex,
      cardOrder,
      pickedCardIndexes,
      activeCardIndex: screen === "choose-scenario" ? activeCardIndex : null,
      activePickerIndex: screen === "choose-scenario" ? activePickerIndex : null,
      dealId: historyDealIdRef.current,
    };
    const serialized = JSON.stringify(saved);
    try { window.sessionStorage.setItem(gameStorageKey, serialized); } catch { /* Tab storage is optional. */ }
    try { window.localStorage.setItem(durableGameStorageKey, serialized); } catch { /* Durable storage may be full or disabled. */ }
  }, [
    hydrated,
    gameStorageKey,
    durableGameStorageKey,
    scenario.id,
    screen,
    assignments,
    distributionMode,
    revealOrder,
    currentIndex,
    cardOrder,
    pickedCardIndexes,
    activeCardIndex,
    activePickerIndex,
  ]);

  useEffect(() => {
    try {
      let savedPreference = window.localStorage.getItem(soundPreferenceKey);
      if (savedPreference === null && scenario.id === "negotiator") {
        savedPreference = window.localStorage.getItem(LEGACY_NEGOTIATOR_SOUND_KEY);
        if (savedPreference !== null) {
          window.localStorage.setItem(soundPreferenceKey, savedPreference);
          window.localStorage.removeItem(LEGACY_NEGOTIATOR_SOUND_KEY);
        }
      }
      setSoundEnabled(savedPreference === "1");
    } catch {
      setSoundEnabled(false);
    }
  }, [scenario.id, soundPreferenceKey]);

  /* Phase 5: custom dialogs stay keyboard-contained and close with Escape. */
  useEffect(() => {
    if (!shuffleConfirmOpen && !summaryOpen) return;

    const dialog = document.querySelector<HTMLElement>(".shuffle-confirm-backdrop [role='dialog']");
    if (!dialog) return;
    const activeDialog: HTMLElement = dialog;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = () => Array.from(activeDialog.querySelectorAll<HTMLElement>(focusableSelector));
    (focusable()[0] ?? activeDialog).focus();

    function handleDialogKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setShuffleConfirmOpen(false);
        setSummaryOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const controls = focusable();
      if (controls.length === 0) {
        event.preventDefault();
        activeDialog.focus();
        return;
      }

      const first = controls[0]!;
      const last = controls[controls.length - 1]!;
      if (event.shiftKey && (document.activeElement === first || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeydown);
    return () => {
      document.removeEventListener("keydown", handleDialogKeydown);
      previousFocus?.focus();
    };
  }, [shuffleConfirmOpen, summaryOpen]);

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
  const currentRoleAspectRatio = currentRoleImage ? imageAspectRatios[currentRoleImage] : undefined;
  const detailCardStyle = currentRoleAspectRatio && viewportSize.height > 0
    ? (() => {
        const maxHeight = viewportSize.width <= 600
          ? viewportSize.height * 0.46
          : Math.min(620, viewportSize.height * 0.58);
        const maxWidth = Math.min(
          viewportSize.width <= 600 ? 360 : 420,
          viewportSize.width - (viewportSize.width <= 600 ? 30 : 40),
          maxHeight * currentRoleAspectRatio,
        );
        return {
          width: `${maxWidth}px`,
          height: `${maxWidth / currentRoleAspectRatio}px`,
          aspectRatio: String(currentRoleAspectRatio),
        };
      })()
    : undefined;
  // Preserve the actual opening order: player-choice follows card-pick order,
  // while sequential mode follows the randomized reveal queue.
  const openedRoleSequence: Assignment[] = assignments
    ? (distributionMode === "player-choice"
        ? pickedCardIndexes.map((cardIndex) => {
            const assignmentIndex = cardOrder[cardIndex];
            return assignmentIndex === undefined ? undefined : assignments[assignmentIndex];
          })
        : revealOrder.map((assignmentIndex) => assignments[assignmentIndex])
      ).filter((assignment): assignment is Assignment => Boolean(assignment))
    : [];

  function playGameSound(kind: "select" | "reveal" | "complete" | "toggle", force = false) {
    if (!soundEnabled && !force) return;
    try {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) return;
      const context = audioContextRef.current ?? new AudioContextConstructor();
      audioContextRef.current = context;
      if (context.state === "suspended") void context.resume().catch(() => undefined);

      const frequencies = { select: 430, reveal: 640, complete: 790, toggle: 520 };
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = kind === "complete" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequencies[kind], now);
      oscillator.frequency.exponentialRampToValueAtTime(frequencies[kind] * 0.78, now + 0.13);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.026, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + 0.2);
    } catch {
      /* Sound is optional; unsupported browsers must keep all game actions working. */
    }
  }

  function triggerGameHaptic(pattern: number | number[]) {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* Haptics are optional and platform-dependent. */
    }
  }

  function toggleGameSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      window.localStorage.setItem(soundPreferenceKey, next ? "1" : "0");
    } catch {
      /* Keep the in-memory toggle usable when browser storage is blocked. */
    }
    if (next) {
      playGameSound("toggle", true);
      triggerGameHaptic(10);
    }
  }

  function revealCurrentRole() {
    setRoleVisible(true);
    playGameSound("reveal");
    triggerGameHaptic(22);
  }

  function clearCurrentGameRecovery() {
    try { window.sessionStorage.removeItem(gameStorageKey); } catch { /* Storage is optional. */ }
    try { window.localStorage.removeItem(durableGameStorageKey); } catch { /* Storage is optional. */ }
  }

  function returnHome() {
    if (historySaving) return;
    if (screen === "done" && !historySaved) {
      setError("ذخیره سابقه بازی تأیید نشده است؛ تا ثبت موفق بازی در این صفحه بمانید.");
      return;
    }
    try { window.sessionStorage.removeItem(TARGET_HANDOFF_KEY); } catch { /* Storage is optional. */ }
    try { window.localStorage.removeItem(TARGET_HANDOFF_KEY); } catch { /* Storage is optional. */ }
    clearCurrentGameRecovery();
    router.push("/");
  }

  async function startGame() {
    if (isDistributing) return;
    setIsDistributing(true);
    setError("");

    try {
      let previousRoleOrder: string[] | undefined;
      try {
        const previousRaw = window.localStorage.getItem(LAST_DEAL_PREFIX + scenario.id);
        if (previousRaw) {
          const parsed: unknown = JSON.parse(previousRaw);
          if (Array.isArray(parsed) && parsed.every((roleId) => typeof roleId === "string")) {
            previousRoleOrder = parsed;
          }
        }
      } catch {
        // Previous-deal memory is optional and never blocks a new deal.
      }

      const selectedScenario = { ...scenario, deck: [...selectedDeckOption.deck] };
      const players = createDefaultPlayers(selectedScenario.deck.length);
      const selectedHandoff = scenario.id === "target" ? null : handoff;
      let nextAssignments: Assignment[];
      let dealId = "";

      let response: Response | null = null;
      try {
        response = await fetch("/api/distribute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenarioId: scenario.id,
            playerCount: selectedScenario.deck.length,
            handoff: selectedHandoff,
            previousRoleOrder,
          }),
          cache: "no-store",
        });
      } catch {
        // Offline PWA use remains supported through the same strict Web Crypto shuffle.
      }

      if (response) {
        const result = await response.json().catch(() => null) as
          | { roleIds?: unknown; dealId?: unknown; error?: unknown }
          | null;
        if (!response.ok) {
          throw new Error(typeof result?.error === "string" ? result.error : "سرور نتوانست نقش‌ها را توزیع کند.");
        }
        if (
          !result ||
          !Array.isArray(result.roleIds) ||
          !result.roleIds.every((roleId) => typeof roleId === "string") ||
          typeof result.dealId !== "string" ||
          result.dealId.length < 8
        ) {
          throw new Error("پاسخ سرور برای توزیع نقش‌ها معتبر نیست.");
        }
        validateRoleOrder(selectedScenario, result.roleIds, selectedHandoff?.reservedPlayerIndex);
        nextAssignments = createAssignmentsFromRoleOrder(selectedScenario, players, result.roleIds, selectedHandoff);
        dealId = result.dealId;
      } else {
        // Offline fallback: Web Crypto is mandatory; Math.random is never used.
        nextAssignments = createAssignments(
          selectedScenario,
          players,
          selectedHandoff,
          globalThis.crypto,
          previousRoleOrder,
        );
        dealId = globalThis.crypto.randomUUID();
      }

      try {
        window.localStorage.setItem(
          LAST_DEAL_PREFIX + scenario.id,
          JSON.stringify(nextAssignments.map((assignment) => assignment.role.id)),
        );
      } catch {
        // Previous-deal memory is optional.
      }

      historyDealIdRef.current = dealId;
      setHistorySaved(false);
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
      setScreen("reveal");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "توزیع نقش انجام نشد.");
      setImagesLoading(false);
    } finally {
      setIsDistributing(false);
    }
  }

  async function saveCompletedDeal(targetPlayerNumber?: number): Promise<void> {
    if (!assignments || !historyDealIdRef.current) {
      throw new Error("شناسه یا اطلاعات این بازی برای ثبت سابقه موجود نیست.");
    }
    if (historySaved) return;

    setHistorySaving(true);
    setError("");
    try {
      // History order must match the order players actually received/revealed the roles.
      // Sequential mode follows the randomized reveal queue; card mode follows tap order.
      const orderedAssignments = distributionMode === "player-choice"
        ? [...pickedCardIndexes, ...(activeCardIndex !== null && !pickedCardIndexes.includes(activeCardIndex) ? [activeCardIndex] : [])]
            .map((cardIndex) => {
              const assignmentIndex = cardOrder[cardIndex];
              return assignmentIndex === undefined ? undefined : assignments[assignmentIndex];
            })
            .filter((assignment): assignment is Assignment => Boolean(assignment))
        : revealOrder
            .map((assignmentIndex) => assignments[assignmentIndex])
            .filter((assignment): assignment is Assignment => Boolean(assignment));

      const historyAssignments = scenario.id === "target" && targetPlayerNumber
        ? assignments.map((assignment, index) => {
            const playerNumber = index + 1;
            const roleId = playerNumber === targetPlayerNumber
              ? "godfather"
              : scenario.roles.find((role) => role.id !== "godfather" && role.team === "citizen")?.id ?? assignment.role.id;
            return { playerNumber, playerName: `بازیکن ${playerNumber}`, roleId };
          })
        : orderedAssignments.map((assignment, index) => ({
            playerNumber: index + 1,
            playerName: `بازیکن ${index + 1}`,
            roleId: assignment.role.id,
          }));

      if (historyAssignments.length !== assignments.length) {
        throw new Error("تعداد نقش‌های آماده‌شده با تعداد بازیکنان برابر نیست؛ سابقه ذخیره نشد.");
      }

      const payload = {
        id: historyDealIdRef.current,
        scenarioId: scenario.id,
        distributionMode,
        assignments: historyAssignments,
      };
      const body = JSON.stringify(payload);
      let lastError = "ذخیره سابقه بازی انجام نشد.";

      // Retry transient failures. The same deal ID prevents duplicate history entries.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const response = await fetch("/api/distribution-history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            cache: "no-store",
          });
          if (response.ok) {
            setHistorySaved(true);
            return;
          }
          const result = await response.json().catch(() => null) as { error?: unknown } | null;
          lastError = typeof result?.error === "string"
            ? result.error
            : `ذخیره سابقه بازی ناموفق بود (کد ${response.status}).`;
          if (response.status < 500 && response.status !== 429) break;
        } catch {
          lastError = "ارتباط با سرور هنگام ذخیره سابقه بازی قطع شد.";
        }
        if (attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 700 * (attempt + 1)));
        }
      }
      throw new Error(lastError);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "ذخیره سابقه بازی انجام نشد.";
      setError(message);
      throw caught instanceof Error ? caught : new Error(message);
    } finally {
      setHistorySaving(false);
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
    playGameSound("select");
    triggerGameHaptic(14);
  }

  async function hideAndContinue() {
    if (distributionMode === "player-choice") {
      if (activeCardIndex === null || activePickerIndex === null || !currentAssignment) return;

      const selectedCardIndex = activeCardIndex;
      const finalPick = pickedCardIndexes.length + 1 >= totalToReveal;
      playGameSound(finalPick ? "complete" : "select");
      triggerGameHaptic(finalPick ? [18, 42, 18] : 9);
      setRoleVisible(false);
      setPickedCardIndexes((current) =>
        current.includes(selectedCardIndex) ? current : [...current, selectedCardIndex],
      );

      if (scenario.id === "target" && currentAssignment.role.id === "godfather") {
        try {
          await saveCompletedDeal(activePickerIndex + 1);
          setScreen("choose-scenario");
        } catch {
          setRoleVisible(true);
          // Keep the selected role visible so the history save can be retried.
        }
        return;
      }
      if (pickedCardIndexes.length + 1 >= totalToReveal) {
        try {
          await saveCompletedDeal();
          setScreen("done");
        } catch {
          setRoleVisible(true);
          // Keep the selected role visible so the history save can be retried.
        }
        return;
      }

      setActiveCardIndex(null);
      setActivePickerIndex(null);
      return;
    }

    const finalSequentialReveal = currentIndex === totalToReveal - 1;
    playGameSound(finalSequentialReveal ? "complete" : "select");
    triggerGameHaptic(finalSequentialReveal ? [18, 42, 18] : 9);
    if (scenario.id === "target" && currentAssignment?.role.id === "godfather") {
      setRoleVisible(false);
      const targetPlayerNumber = Number(currentAssignment.playerId.split("-").pop()) || (currentPlayerIndex ?? 0) + 1;
      try {
        await saveCompletedDeal(targetPlayerNumber);
        setScreen("choose-scenario");
      } catch {
        setRoleVisible(true);
        // Keep the selected role visible so the history save can be retried.
      }
      return;
    }
    if (finalSequentialReveal) {
      // Keep the final role visible while history is saved. Hiding it first
      // temporarily changed the progress calculation from 10/10 back to 9/10.
      try {
        await saveCompletedDeal();
        setRoleVisible(false);
        setScreen("done");
      } catch {
        setRoleVisible(true);
        // Keep the final role visible so the history save can be retried.
      }
      return;
    }
    setRoleVisible(false);
    setCurrentIndex((index) => index + 1);
  }

  function chooseTargetScenario(scenarioId: string) {
    if (currentPlayerIndex === undefined) return;
    const nextHandoff: TargetHandoff = {
      scenarioId,
      reservedPlayerIndex: currentPlayerIndex,
      reservedRoleId: "godfather",
    };
    const serializedHandoff = JSON.stringify(nextHandoff);
    try { window.sessionStorage.setItem(TARGET_HANDOFF_KEY, serializedHandoff); } catch { /* Best-effort tab copy. */ }
    try { window.localStorage.setItem(TARGET_HANDOFF_KEY, serializedHandoff); } catch { /* Durable handoff is best-effort. */ }
    clearCurrentGameRecovery();
    router.push("/scenario/" + scenarioId);
  }

  function restart() {
    clearCurrentGameRecovery();
    if (handoff) {
      try { window.sessionStorage.removeItem(TARGET_HANDOFF_KEY); } catch { /* Storage is optional. */ }
      try { window.localStorage.removeItem(TARGET_HANDOFF_KEY); } catch { /* Storage is optional. */ }
      router.push("/scenario/target");
      return;
    }
    setAssignments(null);
    historyDealIdRef.current = null;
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

  if (!hydrated || !assetsReady) {
    return (
      <div className="app-shell asset-loading-screen">
        <div className="asset-preload-stash" aria-hidden="true">
          {assetPreloadSources.map((asset) => (
            <Image
              key={asset.src}
              src={asset.src}
              alt=""
              width={asset.width}
              height={asset.height}
              sizes={asset.sizes}
              quality={asset.quality}
              loading="eager"
              onLoad={(event) => markAssetPreloaded(asset.src, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
              onError={() => markAssetPreloaded(asset.src)}
            />
          ))}
        </div>
        <div className="asset-loading-panel" role="status" aria-live="polite">
          <span className="asset-loading-symbol" aria-hidden="true">◇</span>
          <p className="eyebrow">RUBAZI CLUB</p>
          <h1>در حال آماده‌سازی نقش‌ها</h1>
          <p>{scenario.nameFa} · تصاویر و کارت‌ها در حال بارگذاری هستند.</p>
          <div
            className="asset-loading-track"
            role="progressbar"
            aria-label="پیشرفت بارگذاری تصاویر"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={assetLoadPercent}
          >
            <span style={{ width: assetLoadPercent + "%" }} />
          </div>
          <small>{assetLoadCount} از {assetPreloadSources.length} تصویر آماده شد</small>
        </div>
      </div>
    );
  }

  return (
      <div className={`app-shell phase1-active phase2-active phase3-active ${phase4Active ? "phase4-active" : ""} ${screen === "reveal" && roleVisible && currentAssignment ? currentAssignment.role.team === "independent" ? "role-reveal-active role-reveal-neutral" : currentAssignment.role.team === "mafia" ? "role-reveal-active role-reveal-mafia" : "role-reveal-active role-reveal-citizen" : ""}`} data-game-theme={gameTheme}>
      <a className="skip-to-content" href="#game-main">رفتن به محتوای بازی</a>
      <header className={`topbar topbar-with-back ${screen === "reveal" || screen === "done" ? "topbar-with-shuffle" : ""}`}>
        <button className="brand" onClick={returnHome} aria-label="بازگشت به RB Rubazi club">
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
        </button>
        {screen !== "done" && (
          <button
            type="button"
            className="text-button phase3-sound-toggle"
            onClick={toggleGameSound}
            aria-label={soundEnabled ? "خاموش کردن صدا" : "روشن کردن صدا"}
            aria-pressed={soundEnabled}
            title={soundEnabled ? "صدا روشن" : "صدا خاموش"}
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            <span>{soundEnabled ? "صدا روشن" : "صدا خاموش"}</span>
          </button>
        )}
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
        <button className="text-button" onClick={returnHome} disabled={historySaving}>
          بازگشت
        </button>
      </header>

      <main id="game-main" className="game-main" tabIndex={-1}>
        {error && <div className="game-history-save-error" role="alert">{error}</div>}
        <div className="game-screen-transition">
          {screen === "start" && (
            <section key="start" className="game-start-panel scenario-setup-panel">
              {scenarioImage && (
                <Image
                  className="scenario-setup-background"
                  src={scenarioImage}
                  alt=""
                  fill
                  sizes="(max-width: 600px) calc(100vw - 56px), (max-width: 900px) 90vw, 720px"
                  quality={45}
                  loading="eager"
                  fetchPriority="high"
                />
              )}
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
              <div className="distribution-mode-selector"
                >
                <p>روش پخش نقش‌ها</p>
                <div className="distribution-mode-options">
                  <button type="button"
                     className={`distribution-mode-option ${distributionMode === "sequential" ? "selected" : ""}`} onClick={() => setDistributionMode("sequential")} aria-pressed={distributionMode === "sequential"}>
                    {distributionMode === "sequential" && (
                      <span className="mode-choice-waterline" />
                    )}
                    <strong>نمایش ردیفی</strong>
                    <span>نمایش یک نقش در هر مرحله؛ روش فعلی.</span>
                  </button>
                  <button type="button"
                     className={`distribution-mode-option ${distributionMode === "player-choice" ? "selected" : ""}`} onClick={() => setDistributionMode("player-choice")} aria-pressed={distributionMode === "player-choice"}>
                    {distributionMode === "player-choice" && (
                      <span className="mode-choice-waterline" />
                    )}
                    <strong>با انتخاب بازیکن</strong>
                    <span>همه کارت‌ها دیده می‌شوند و هر بازیکن یکی را انتخاب می‌کند.</span>
                  </button>
                </div>
              </div>
              {error && <p className="inline-error">{error}</p>}
              <button className="primary-button full-button start-distribution-button" onClick={startGame} disabled={imagesLoading || isDistributing}>
                {isDistributing ? "در حال بُر زدن و بررسی نقش‌ها…" : imagesLoading ? "در حال آماده‌سازی تصاویر…" : "پخش نقش‌ها"} <ArrowRight size={17} />
              </button>
            </section>
          )}

          {screen === "reveal" && distributionMode === "sequential" && currentAssignment && currentPlayerIndex !== undefined && (
            <section key="sequential-reveal" className={`reveal-section ${roleVisible ? "shared-role-reveal-layout" : ""}`}>
              <div className="progress-header">
                <span>پخش نقش‌ها</span>
                <strong dir="ltr" aria-live="polite" aria-atomic="true" key={completedCount}>{completedCount} / {totalToReveal}</strong>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-label="پیشرفت پخش نقش‌ها"
                aria-valuemin={0}
                aria-valuemax={totalToReveal}
                aria-valuenow={completedCount}
                aria-valuetext={`${completedCount} از ${totalToReveal} نقش`}
              >
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
              {roleVisible && (
                <h2 className="selected-role-scenario-title">سناریو {scenario.nameFa}</h2>
              )}
              <div className="sequential-card-stage">
                <button
                  type="button"
                  className={`role-card-tap-target sequential-role-card ${roleVisible ? "is-revealed" : "is-hidden"}`}
                  onClick={roleVisible ? hideAndContinue : revealCurrentRole}
                  aria-label={roleVisible
                    ? scenario.id === "target" && currentAssignment.role.id === "godfather"
                      ? "پنهان کردن نقش و انتخاب سناریو"
                      : currentIndex === totalToReveal - 1
                        ? "پنهان کردن نقش و پایان"
                        : "پنهان کردن نقش و رفتن به نفر بعد"
                    : "نمایش نقش بازیکن"}
                >
                  {roleVisible ? (
                    <>
                      <div className="reveal-role-image-frame">
                        {currentRoleImage ? (
                          <Image
                            className="role-portrait"
                            src={currentRoleImage}
                            alt={currentAssignment.role.nameFa}
                            fill
                            sizes="330px"
                            quality={52}
                            loading="eager"
                            fetchPriority="high"
                          />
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
                    </>
                  ) : (
                    <>
                      <Image
                        className="hidden-role-portrait"
                        src={hiddenRoleBackgroundImage || "/fox-icon.svg?v=3"}
                        alt=""
                        fill
                        sizes="330px"
                        quality={45}
                        loading="eager"
                      />
                      <div className="hidden-role-copy">
                        <strong>نقش آماده است</strong>
                        <span>بازیکن {currentPlayerIndex + 1} نمایش را انتخاب کند.</span>
                      </div>
                    </>
                  )}
                </button>
              </div>
              {!roleVisible ? (
                <button className="primary-button full-button reveal-action" onClick={revealCurrentRole}>نمایش نقش <Eye size={16} /></button>
              ) : (
                <button className="secondary-button full-button reveal-action" onClick={hideAndContinue}>
                  <EyeOff size={16} /> {scenario.id === "target" && currentAssignment.role.id === "godfather" ? "پنهان کردن و انتخاب سناریو" : currentIndex === totalToReveal - 1 ? "پنهان کردن و پایان" : "پنهان کردن و نفر بعد"}
                </button>
              )}
            </section>
          )}

          {screen === "reveal" && distributionMode === "player-choice" && assignments && (
            roleVisible && currentAssignment && activeCardIndex !== null ? (
              <section key="selected-role-detail" className="reveal-section pick-deck-section selected-role-detail-page shared-role-reveal-layout">
                    <div className="progress-header">
                      <span>پخش نقش‌ها</span>
                      <strong dir="ltr" aria-live="polite" aria-atomic="true">{completedCount} / {totalToReveal}</strong>
                    </div>
                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-label="پیشرفت پخش نقش‌ها"
                      aria-valuemin={0}
                      aria-valuemax={totalToReveal}
                      aria-valuenow={completedCount}
                      aria-valuetext={`${completedCount} از ${totalToReveal} نقش`}
                    >
                      <div className="progress-fill" style={{ width: progress + "%" }} />
                    </div>
                    <h2 className="selected-role-scenario-title">سناریو {scenario.nameFa}</h2>
                <div className="pick-role-reveal">
                  <div className="sequential-card-stage pick-role-reveal-stage" style={detailCardStyle}>
                    <button
                      type="button"
                      className="role-card-tap-target sequential-role-card revealed-role"
                      onClick={hideAndContinue}
                      aria-label="بازگشت به فهرست کارت‌ها"
                    >
                      <div className="reveal-role-image-frame">
                        {currentRoleImage ? (
                          <Image
                            className="role-portrait"
                            src={currentRoleImage}
                            alt={currentAssignment.role.nameFa}
                            fill
                            sizes="330px"
                            quality={52}
                            loading="eager"
                            fetchPriority="high"
                          />
                        ) : (
                          <span className="role-card-emblem"><Eye size={30} strokeWidth={1.5} /></span>
                        )}
                      </div>
                      <div className="revealed-role-details">
                        <strong>{currentAssignment.role.nameFa}</strong>
                        <span className={"team-pill " + (currentAssignment.role.team === "mafia" ? "mafia-pill" : currentAssignment.role.team === "independent" ? "independent-pill" : "citizen-pill")}>
                          {currentAssignment.role.team === "mafia" ? "مافیا" : currentAssignment.role.team === "independent" ? "مستقل" : "شهروند"}
                        </span>
                      </div>
                    </button>
                  </div>
                  <button type="button" className="secondary-button full-button reveal-action" onClick={hideAndContinue}>
                    بازگشت به کارت‌ها
                  </button>
                </div>
              </section>
            ) : (
              <section key="player-choice" className={`reveal-section pick-deck-section ${scenario.id === "bazpors" ? "bazpors-pick-deck" : ""}`}>
                <div className="progress-header">
                  <span>انتخاب کارت توسط بازیکنان</span>
                  <strong dir="ltr" aria-live="polite" aria-atomic="true" key={completedCount}>{completedCount} / {totalToReveal}</strong>
                </div>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label="پیشرفت انتخاب کارت‌ها"
                  aria-valuemin={0}
                  aria-valuemax={totalToReveal}
                  aria-valuenow={completedCount}
                  aria-valuetext={`${completedCount} از ${totalToReveal} کارت انتخاب شد`}
                >
                  <div className="progress-fill" style={{ width: progress + "%" }} />
                </div>
                <p className="pick-deck-hint">
                  بازیکن {pickedCardIndexes.length + 1} از میان کارت‌های باقی‌مانده یک کارت را انتخاب کند.
                </p>
                <div className="pick-card-grid pick-card-grid-mobile">
                  {cardOrder.map((assignmentIndex, cardIndex) => {
                    const isPicked = pickedCardIndexes.includes(cardIndex);
                    return (
                      <button
                        key={"pick-card-" + cardIndex}
                        type="button"
                        className={"pick-role-card" + (isPicked ? " picked" : "")}
                        onClick={() => chooseRoleCard(cardIndex)}
                        disabled={isPicked || imagesLoading}
                        aria-label={isPicked
                          ? "کارت " + (cardIndex + 1) + " قبلاً انتخاب شده است"
                          : "بازیکن " + (pickedCardIndexes.length + 1) + " کارت " + (cardIndex + 1) + " را انتخاب کند"}
                      >
                        {isPicked ? (
                          <span className="pick-card-status"><CheckCircle2 size={21} strokeWidth={2.3} />انتخاب شد</span>
                        ) : (
                          <>
                            <Image
                              src={hiddenRoleBackgroundImage || "/fox-icon.svg?v=3"}
                              alt=""
                              fill
                              sizes="(max-width: 600px) 128px, (max-width: 900px) 180px, 210px"
                              quality={42}
                              loading="eager"
                            />
                            <span>انتخاب کارت</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )
          )}

          {screen === "choose-scenario" && (
            <section key="choose-scenario" className="flow-panel done-panel">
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
            </section>
          )}

          {screen === "done" && (
            <section key="done" className="flow-panel done-panel">
              <span className="done-mark"><Shield size={24} /></span>
              <h1>پخش نقش‌ها تمام شد</h1>
              <button className="primary-button full-button" onClick={returnHome}>بازگشت به سناریوها <ArrowRight size={16} /></button>
              <button className="secondary-button full-button" onClick={restart}>{handoff ? "شروع دوباره تارگت" : "پخش دوباره"}</button>
            </section>
          )}
        </div>
      </main>

      <>
        {shuffleConfirmOpen && (
          <div className="shuffle-confirm-backdrop">
            <section className="shuffle-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="shuffle-confirm-title" aria-describedby="shuffle-confirm-description" tabIndex={-1}>
              <p className="eyebrow">NEW DEAL</p>
              <h2 id="shuffle-confirm-title">بُر زدن دوباره؟</h2>
              <p id="shuffle-confirm-description">تمام نقش‌های این دست از ابتدا با ترکیب تازه پخش می‌شوند. نقش‌هایی که قبلاً دیده شده‌اند نیز تغییر می‌کنند.</p>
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
            </section>
          </div>
        )}
      </>

      <>
        {summaryOpen && screen === "done" && assignments && (
          <div className="shuffle-confirm-backdrop role-summary-backdrop">
            <section className="shuffle-confirm-dialog role-summary-dialog" role="dialog" aria-modal="true" aria-labelledby="role-summary-title" aria-describedby="role-summary-description" tabIndex={-1}>
              <div className="role-summary-heading">
                <div>
                  <p className="eyebrow">DEAL SUMMARY</p>
                  <h2 id="role-summary-title">ترتیب نمایش نقش‌ها</h2>
                  <p id="role-summary-description">شماره هر بازیکن بر اساس نوبتی است که نقش او باز شده است.</p>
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
                {openedRoleSequence.map((assignment, index) => (
                  <div className="role-summary-row" key={`${assignment.playerId}-${index}`}>
                    <span className="role-summary-order">
                      <strong>{index + 1}</strong>
                      <small>شماره</small>
                    </span>
                    <div className="role-summary-name">
                      <strong>{assignment.role.nameFa}</strong>
                      <span className={`team-pill ${assignment.role.team === "mafia" ? "mafia-pill" : assignment.role.team === "independent" ? "independent-pill" : "citizen-pill"}`}>
                        {assignment.role.team === "mafia" ? "مافیا" : assignment.role.team === "independent" ? "مستقل" : "شهروند"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="secondary-button full-button"
                onClick={() => setSummaryOpen(false)}
              >
                بستن
              </button>
            </section>
          </div>
        )}
      </>
      </div>
  );
}