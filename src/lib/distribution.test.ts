import test from "node:test";
import assert from "node:assert/strict";
import { buildGameDeck, createAssignments, secureRandomInt, secureShuffle, validateScenario } from "./distribution.ts";
import { SCENARIOS, TARGET_DECK, getScenario } from "./scenarios.ts";

const players = Array.from({ length: 10 }, (_, index) => ({
  id: `player-${index + 1}`,
  name: `بازیکن ${index + 1}`,
}));

function counts(items: string[]): Record<string, number> {
  return items.reduce<Record<string, number>>((result, item) => {
    result[item] = (result[item] ?? 0) + 1;
    return result;
  }, {});
}

function sequenceCrypto(values: number[]): Crypto {
  let cursor = 0;
  return {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (!(array instanceof Uint32Array)) throw new Error("Expected Uint32Array");
      array[0] = values[cursor++] ?? 0;
      return array;
    },
  } as Crypto;
}

test("catalogue contains only the five requested 10-player scenarios", () => {
  assert.deepEqual(SCENARIOS.map((scenario) => scenario.id), [
    "negotiator", "bazpors", "nomayandeh", "target", "classic",
  ]);
  for (const scenario of SCENARIOS) {
    assert.equal(scenario.deck.length, 10, `${scenario.nameFa} has ten cards`);
    validateScenario(scenario);
  }
});

test("Negotiator deck matches the requested exact composition", () => {
  assert.deepEqual(counts(getScenario("negotiator")!.deck), {
    "simple-mafia": 1, godfather: 1, negotiator: 1, detective: 1, doctor: 1,
    sniper: 1, journalist: 1, armored: 1, "simple-citizen": 2,
  });
});

test("Bazpors deck matches the requested exact composition", () => {
  assert.deepEqual(counts(getScenario("bazpors")!.deck), {
    godfather: 1, nato: 1, shayad: 1, detective: 1, doctor: 1, hunter: 1,
    bazpors: 1, roointan: 1, "simple-citizen": 2,
  });
});

test("Representative deck matches the requested exact composition", () => {
  assert.deepEqual(counts(getScenario("nomayandeh")!.deck), {
    godfather: 1, hacker: 1, yaghi: 1, doctor: 1, lawyer: 1, bodyguard: 1,
    minelayer: 1, guide: 1, "simple-citizen": 2,
  });
});

test("Target pool contains exactly one Godfather and nine simple citizens", () => {
  assert.equal(TARGET_DECK.length, 10);
  assert.deepEqual(counts(TARGET_DECK), { godfather: 1, "simple-citizen": 9 });
});

test("Target distribution gives ten roles and can place Godfather in every player position", () => {
  const scenario = getScenario("target")!;
  for (let godfatherPosition = 0; godfatherPosition < 10; godfatherPosition += 1) {
    const shuffleValues = Array.from({ length: 9 }, (_, offset) => {
      const index = 9 - offset;
      return index === godfatherPosition ? 0 : index;
    });
    const assignments = createAssignments(scenario, players, null, sequenceCrypto(shuffleValues));
    const roleIds = assignments.map((assignment) => assignment.role.id);
    assert.equal(assignments.length, 10);
    assert.deepEqual(counts(roleIds), { godfather: 1, "simple-citizen": 9 });
    assert.equal(roleIds[godfatherPosition], "godfather");
  }
});

test("the four playable decks contain exactly three Mafia and seven Citizen cards", () => {
  for (const scenario of SCENARIOS.filter((item) => item.id !== "target")) {
    const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
    const mafia = scenario.deck.filter((id) => rolesById.get(id)?.team === "mafia").length;
    const citizens = scenario.deck.filter((id) => rolesById.get(id)?.team === "citizen").length;
    assert.equal(mafia, 3, `${scenario.nameFa} Mafia count`);
    assert.equal(citizens, 7, `${scenario.nameFa} Citizen count`);
  }
});

test("Classic deck matches the requested exact composition", () => {
  assert.deepEqual(counts(getScenario("classic")!.deck), {
    godfather: 1, "simple-mafia": 1, terrorist: 1, doctor: 1, detective: 1, "simple-citizen": 5,
  });
});

test("secure integer generation is in range and rejects modulo-biased overflow values", () => {
  const fakeCrypto = sequenceCrypto([0xffff_ffff, 19]);
  assert.equal(secureRandomInt(10, fakeCrypto), 9);
  assert.equal(secureRandomInt(1, sequenceCrypto([0])), 0);
  assert.throws(() => secureRandomInt(0));
});

test("secure shuffle preserves every card including duplicates", () => {
  const deck = ["a", "b", "b", "c", "d"];
  assert.deepEqual(counts(secureShuffle(deck)), counts(deck));
});

test("normal distribution gives each player one role from the exact deck", () => {
  const scenario = getScenario("negotiator")!;
  const assignments = createAssignments(scenario, players);
  assert.equal(assignments.length, 10);
  assert.deepEqual(counts(assignments.map((assignment) => assignment.role.id)), counts(scenario.deck));
  assert.equal(new Set(assignments.map((assignment) => assignment.playerId)).size, 10);
});

test("Target can reserve Godfather at every player position", () => {
  const scenario = getScenario("bazpors")!;
  for (let reservedPlayerIndex = 0; reservedPlayerIndex < 10; reservedPlayerIndex += 1) {
    const handoff = { scenarioId: "bazpors", reservedPlayerIndex, reservedRoleId: "godfather" as const };
    const assignments = createAssignments(scenario, players, handoff);
    assert.equal(assignments.length, 10);
    assert.equal(assignments[reservedPlayerIndex]!.role.id, "godfather");
    assert.deepEqual(counts(assignments.map((assignment) => assignment.role.id)), counts(scenario.deck));
  }
});

test("Target deck places Godfather at the reserved slot and shuffles all other nine cards", () => {
  const scenario = getScenario("bazpors")!;
  const deck = buildGameDeck(scenario, globalThis.crypto, 6);
  assert.equal(deck.length, 10);
  assert.equal(deck[6], "godfather");
  assert.deepEqual(counts(deck.filter((_, index) => index !== 6)), counts(scenario.deck.filter((id) => id !== "godfather")));
});

test("reserved Godfather rejects a scenario without that role", () => {
  const scenario = {
    ...getScenario("classic")!,
    deck: getScenario("classic")!.deck.filter((id) => id !== "godfather"),
  };
  assert.throws(() => buildGameDeck(scenario, globalThis.crypto, 2));
});

test("validation rejects incomplete decks and unknown roles", () => {
  const scenario = getScenario("classic")!;
  assert.throws(() => validateScenario({ ...scenario, deck: scenario.deck.slice(1) }));
  assert.throws(() => validateScenario({ ...scenario, deck: [...scenario.deck.slice(0, 9), "missing"] }));
});

test("assignment rejects non-ten-player or duplicate-player-ID rosters", () => {
  const scenario = getScenario("classic")!;
  assert.throws(() => createAssignments(scenario, players.slice(0, 9)));
  const duplicateIds = players.map((player, index) => index === 9 ? { ...player, id: players[0]!.id } : player);
  assert.throws(() => createAssignments(scenario, duplicateIds));
});
