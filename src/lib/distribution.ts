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
const VALID_TEAMS = new Set(["mafia", "citizen", "independent"]);

/**
 * Return an unbiased integer using Web Crypto. There is deliberately no
 * Math.random fallback: an insecure environment must fail closed.
 */
export function secureRandomInt(maxExclusive: number, cryptoProvider: Crypto = globalThis.crypto): number {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > UINT32_RANGE) {
    throw new Error("بازهٔ عدد تصادفی معتبر نیست.");
  }
  if (!cryptoProvider || typeof cryptoProvider.getRandomValues !== "function") {
    throw new Error("مولد تصادفی امن در این دستگاه در دسترس نیست.");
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
  if (!Array.isArray(players) || players.length !== expectedCount) {
    throw new Error(`این سناریو دقیقاً برای ${expectedCount} بازیکن است.`);
  }
  if (players.some((player) =>
    !player ||
    typeof player.id !== "string" ||
    !player.id.trim() ||
    typeof player.name !== "string" ||
    !player.name.trim()
  )) {
    throw new Error("اطلاعات یکی از بازیکنان معتبر نیست.");
  }
  if (new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error("شناسهٔ بازیکنان تکراری است.");
  }
}

export function validateScenario(scenario: ScenarioConfig): void {
  if (
    !scenario ||
    typeof scenario.id !== "string" ||
    !scenario.id.trim() ||
    typeof scenario.nameFa !== "string" ||
    !scenario.nameFa.trim() ||
    !Array.isArray(scenario.roles) ||
    !Array.isArray(scenario.deck) ||
    scenario.deck.length < 10 ||
    scenario.deck.length > 20
  ) {
    throw new Error("اطلاعات یا تعداد کارت‌های سناریو معتبر نیست.");
  }

  const rolesById = new Map<string, RoleDefinition>();
  for (const role of scenario.roles) {
    if (
      !role ||
      typeof role.id !== "string" ||
      !role.id.trim() ||
      typeof role.nameFa !== "string" ||
      !role.nameFa.trim() ||
      !VALID_TEAMS.has(role.team) ||
      rolesById.has(role.id)
    ) {
      throw new Error(`${scenario.nameFa}: تعریف نقش‌ها معتبر نیست یا شناسهٔ تکراری دارد.`);
    }
    rolesById.set(role.id, role);
  }

  for (const roleId of scenario.deck) {
    if (typeof roleId !== "string" || !rolesById.has(roleId)) {
      throw new Error(`${scenario.nameFa}: نقش تعریف‌نشده در ترکیب وجود دارد (${String(roleId)}).`);
    }
  }

  if (scenario.id === "target") {
    const godfatherCount = scenario.deck.filter((id) => id === "godfather").length;
    const citizenCount = scenario.deck.filter((id) => id === "simple-citizen").length;
    if (
      scenario.deck.length !== 10 ||
      godfatherCount !== 1 ||
      citizenCount !== 9 ||
      rolesById.get("godfather")?.team !== "mafia" ||
      rolesById.get("simple-citizen")?.team !== "citizen"
    ) {
      throw new Error("تارگت باید دقیقاً ۱ پدرخوانده و ۹ شهروند ساده داشته باشد.");
    }
  }
}

/**
 * Verify that a role order is a complete permutation of the scenario deck.
 * Duplicate role IDs are permitted only to the extent that the configured
 * deck contains those duplicates (for example, multiple simple citizens).
 */
export function validateRoleOrder(
  scenario: ScenarioConfig,
  roleOrder: readonly string[],
  reservedPlayerIndex?: number,
): void {
  validateScenario(scenario);
  if (!Array.isArray(roleOrder) || roleOrder.length !== scenario.deck.length) {
    throw new Error("تعداد نقش‌های تولیدشده با تعداد بازیکنان مطابقت ندارد.");
  }

  const expected = new Map<string, number>();
  const actual = new Map<string, number>();
  for (const id of scenario.deck) expected.set(id, (expected.get(id) ?? 0) + 1);
  for (const id of roleOrder) {
    if (typeof id !== "string" || !expected.has(id)) {
      throw new Error("ترکیب نقش‌های تولیدشده شامل نقش نامعتبر است.");
    }
    actual.set(id, (actual.get(id) ?? 0) + 1);
  }

  if (
    expected.size !== actual.size ||
    Array.from(expected.entries()).some(([id, count]) => actual.get(id) !== count)
  ) {
    throw new Error("ترکیب نقش‌های تولیدشده با ترکیب سناریو مطابقت ندارد.");
  }

  if (reservedPlayerIndex !== undefined) {
    if (
      !Number.isInteger(reservedPlayerIndex) ||
      reservedPlayerIndex < 0 ||
      reservedPlayerIndex > 9 ||
      reservedPlayerIndex >= roleOrder.length ||
      roleOrder[reservedPlayerIndex] !== "godfather"
    ) {
      throw new Error("جایگاه پدرخوانده در توزیع معتبر نیست.");
    }
  }
}

function validateHandoff(
  scenario: ScenarioConfig,
  players: Player[],
  handoff?: TargetHandoff | null,
): void {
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

  const shuffledRemaining = secureShuffle(deck, cryptoProvider);
  let nextCard = 0;
  const result = Array.from({ length: scenario.deck.length }, (_, playerIndex) => {
    if (playerIndex === reservedPlayerIndex) return "godfather";
    const roleId = shuffledRemaining[nextCard];
    nextCard += 1;
    if (!roleId) throw new Error("ترکیب کارت‌ها کامل نیست.");
    return roleId;
  });
  validateRoleOrder(scenario, result, reservedPlayerIndex);
  return result;
}

/** Build assignments from a server-generated or locally generated role order. */
export function createAssignmentsFromRoleOrder(
  scenario: ScenarioConfig,
  players: Player[],
  roleOrder: readonly string[],
  handoff?: TargetHandoff | null,
): Assignment[] {
  validateScenario(scenario);
  validatePlayers(players, scenario.deck.length);
  validateHandoff(scenario, players, handoff);
  validateRoleOrder(scenario, roleOrder, handoff?.reservedPlayerIndex);

  const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
  return roleOrder.map((roleId, index) => {
    const role = rolesById.get(roleId);
    if (!role) throw new Error(`نقش ${roleId} پیدا نشد.`);
    return {
      playerId: players[index]!.id,
      playerName: players[index]!.name.trim(),
      role,
    };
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
  validateHandoff(scenario, players, handoff);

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

  return createAssignmentsFromRoleOrder(scenario, players, gameDeck, handoff);
}
