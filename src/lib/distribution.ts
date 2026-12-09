import type { RoleDefinition, ScenarioConfig, TargetHandoff } from "./scenarios.ts";

export interface Player {
  id: string;
  name: string;
}

export interface Assignment {
  playerId: string;
  playerName: string;
  role: RoleDefinition;
}

const UINT32_RANGE = 0x1_0000_0000;

/**
 * Returns an unbiased integer using the browser/OS cryptographic random source.
 * Rejection sampling avoids the modulo bias produced by value % maxExclusive.
 */
export function secureRandomInt(maxExclusive: number, cryptoProvider: Crypto | undefined = globalThis.crypto): number {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > UINT32_RANGE) {
    throw new Error("بازهٔ عدد تصادفی معتبر نیست.");
  }
  // Web Crypto is preferred. Math.random is a compatibility fallback for older or restricted browsers.
  if (!cryptoProvider || typeof cryptoProvider.getRandomValues !== "function") {
    return Math.floor(Math.random() * maxExclusive);
  }

  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  let value = 0;
  do {
    cryptoProvider.getRandomValues(buffer);
    value = buffer[0]!;
  } while (value >= limit);

  return value % maxExclusive;
}

/** Fresh Fisher–Yates shuffle. Every swap uses an unbiased CSPRNG integer. */
export function secureShuffle<T>(items: readonly T[], cryptoProvider: Crypto = globalThis.crypto): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = secureRandomInt(index + 1, cryptoProvider);
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result;
}

function validatePlayers(players: Player[], expectedCount: number): void {
  if (players.length !== expectedCount) {
    throw new Error(`این سناریو دقیقاً برای ${expectedCount} بازیکن است.`);
  }
  if (players.some((player) => !player.name.trim())) throw new Error("نام بازیکن معتبر نیست.");
  if (new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error("شناسهٔ بازیکنان تکراری است.");
  }
}

export function validateScenario(scenario: ScenarioConfig): void {
  if (scenario.deck.length < 10 || scenario.deck.length > 20) {
    throw new Error(`${scenario.nameFa}: ترکیب باید بین ۱۰ تا ۲۰ کارت داشته باشد.`);
  }
  const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
  if (rolesById.size !== scenario.roles.length) throw new Error(`${scenario.nameFa}: شناسهٔ نقش تکراری است.`);
  for (const roleId of scenario.deck) {
    if (!rolesById.has(roleId)) throw new Error(`${scenario.nameFa}: نقش تعریف‌نشده در ترکیب وجود دارد (${roleId}).`);
  }
  if (scenario.id === "target") {
    const godfatherCount = scenario.deck.filter((id) => id === "godfather").length;
    const citizenCount = scenario.deck.filter((id) => id === "simple-citizen").length;
    if (scenario.deck.length !== 10 || godfatherCount !== 1 || citizenCount !== 9) {
      throw new Error("تارگت باید دقیقاً ۱ پدرخوانده و ۹ شهروند ساده داشته باشد.");
    }
  }
}

/**
 * Returns cards aligned to player indexes. For a Target handoff, the
 * Godfather is pinned to the selected player slot while every other card is
 * freshly shuffled across the remaining slots.
 */
export function buildGameDeck(
  scenario: ScenarioConfig,
  cryptoProvider: Crypto = globalThis.crypto,
  reservedPlayerIndex?: number,
): string[] {
  validateScenario(scenario);
  const deck = [...scenario.deck];

  if (reservedPlayerIndex === undefined) return secureShuffle(deck, cryptoProvider);
  if (!Number.isInteger(reservedPlayerIndex) || reservedPlayerIndex < 0 || reservedPlayerIndex >= deck.length) {
    throw new Error("شمارهٔ بازیکن پدرخوانده معتبر نیست.");
  }

  const godfatherIndex = deck.indexOf("godfather");
  if (godfatherIndex < 0) throw new Error("این سناریو کارت پدرخوانده ندارد.");
  deck.splice(godfatherIndex, 1);
  if (deck.length !== scenario.deck.length - 1) {
    throw new Error("پس از کنار گذاشتن پدرخوانده، تعداد کارت‌های باقی‌مانده معتبر نیست.");
  }

  const shuffledRemaining = secureShuffle(deck, cryptoProvider);
  let nextCard = 0;
  return Array.from({ length: scenario.deck.length }, (_, playerIndex) => {
    if (playerIndex === reservedPlayerIndex) return "godfather";
    const roleId = shuffledRemaining[nextCard];
    nextCard += 1;
    if (!roleId) throw new Error("ترکیب کارت‌ها کامل نیست.");
    return roleId;
  });
}

export function createAssignments(
  scenario: ScenarioConfig,
  players: Player[],
  handoff?: TargetHandoff | null,
  cryptoProvider: Crypto = globalThis.crypto,
  previousRoleOrder?: readonly string[],
): Assignment[] {
  validateScenario(scenario);
  validatePlayers(players, scenario.deck.length);

  if (handoff && (
    handoff.scenarioId !== scenario.id ||
    handoff.reservedRoleId !== "godfather" ||
    !Number.isInteger(handoff.reservedPlayerIndex) ||
    handoff.reservedPlayerIndex < 0 ||
    handoff.reservedPlayerIndex > 9 ||
    handoff.reservedPlayerIndex >= players.length
  )) {
    throw new Error("اطلاعات انتقال نقش پدرخوانده با این سناریو مطابقت ندارد.");
  }

  const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
  let gameDeck = buildGameDeck(scenario, cryptoProvider, handoff?.reservedPlayerIndex);
  if (previousRoleOrder?.length === gameDeck.length) {
    let attempts = 0;
    while (gameDeck.every((roleId, index) => roleId === previousRoleOrder[index]) && attempts < 256) {
      gameDeck = buildGameDeck(scenario, cryptoProvider, handoff?.reservedPlayerIndex);
      attempts += 1;
    }
    if (gameDeck.every((roleId, index) => roleId === previousRoleOrder[index])) {
      throw new Error("توزیع جدید با توزیع قبلی تفاوت ندارد؛ دوباره تلاش کنید.");
    }
  }

  return gameDeck.map((roleId, index) => {
    const role = rolesById.get(roleId);
    if (!role) throw new Error(`نقش ${roleId} پیدا نشد.`);
    return {
      playerId: players[index]!.id,
      playerName: players[index]!.name.trim(),
      role,
    };
  });
}
