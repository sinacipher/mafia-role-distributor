import test from "node:test";
import assert from "node:assert/strict";
import { buildGameDeck, createAssignments, createAssignmentsFromRoleOrder, secureRandomInt, secureShuffle, validateRoleOrder, validateScenario } from "./distribution.ts";
import { SCENARIOS, TARGET_DECK, getScenario, getScenarioDeckOptions } from "./scenarios.ts";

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

test("catalogue contains all nine scenarios and validates every base deck", () => {
  assert.deepEqual(SCENARIOS.map((scenario) => scenario.id), [
    "negotiator", "bazpors", "nomayandeh", "takavar", "hannibal",
    "mythic", "dentist", "target", "classic",
  ]);
  for (const scenario of SCENARIOS) {
    assert.ok([10, 12].includes(scenario.deck.length), `${scenario.nameFa} has a supported player count`);
    validateScenario(scenario);
  }
});

test("Negotiator uses the exact requested Persian role names and deck", () => {
  const scenario = getScenario("negotiator")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "مذاکره‌کننده", "رئیس مافیا", "مافیا ساده", "خبرنگار", "تک‌تیرانداز",
    "پزشک", "کارآگاه", "شهروند ساده", "زره‌پوش",
  ]);
  assert.deepEqual(counts(scenario.deck), {
    negotiator: 1, godfather: 1, "simple-mafia": 1, journalist: 1, sniper: 1,
    doctor: 1, detective: 1, "simple-citizen": 2, armored: 1,
  });
});

test("Bazpors uses the exact requested Persian role names and deck", () => {
  const scenario = getScenario("bazpors")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "کارآگاه", "پزشک", "محقق", "رویین‌تن", "بازپرس", "شهروند ساده", "مافیا ساده", "اسنایپر",
    "رئیس مافیا", "ناتو", "شیاد",
  ]);
  assert.deepEqual(counts(scenario.deck), {
    godfather: 1, nato: 1, shayad: 1, detective: 1, doctor: 1,
    researcher: 1, bazpors: 1, roointan: 1, "simple-citizen": 2,
  });
});

test("Bazpors offers the exact 10, 12 and 13-player role combinations", () => {
  const scenario = getScenario("bazpors")!;
  const options = getScenarioDeckOptions(scenario);
  assert.deepEqual(options.map((option) => option.playerCount), [10, 12, 13]);
  assert.equal(options[0]!.detail, "ترکیب فعلی");
  assert.deepEqual(counts(options[0]!.deck), {
    godfather: 1, nato: 1, shayad: 1, detective: 1, doctor: 1,
    researcher: 1, bazpors: 1, roointan: 1, "simple-citizen": 2,
  });
  assert.deepEqual(counts(options[1]!.deck), {
    godfather: 1, nato: 1, shayad: 1, detective: 1, doctor: 1,
    researcher: 1, bazpors: 1, roointan: 1, "simple-citizen": 2,
    "simple-mafia": 1, sniper: 1,
  });
  assert.deepEqual(counts(options[2]!.deck), {
    godfather: 1, nato: 1, shayad: 1, detective: 1, doctor: 1,
    researcher: 1, bazpors: 1, roointan: 1, "simple-citizen": 3,
    "simple-mafia": 1, sniper: 1,
  });
});

test("Representative uses the exact requested Persian role names and deck", () => {
  const scenario = getScenario("nomayandeh")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "گادفادر", "هکر", "یاغی", "شهروند ساده", "راهنما",
    "پزشک", "وکیل", "محافظ", "مین‌گذار",
  ]);
  assert.deepEqual(counts(scenario.deck), {
    godfather: 1, hacker: 1, yaghi: 1, "simple-citizen": 2,
    guide: 1, doctor: 1, lawyer: 1, bodyguard: 1, minelayer: 1,
  });
});

test("Takavar uses the exact requested Persian role names and deck", () => {
  const scenario = getScenario("takavar")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "گروگان گیر", "گادفادر", "ناتو", "تفنگدار", "نگهبان",
    "پزشک", "کارآگاه", "تکاور", "شهروند ساده",
  ]);
  assert.deepEqual(counts(scenario.deck), {
    "hostage-taker": 1, godfather: 1, nato: 1, rifleman: 1, guard: 1,
    doctor: 1, detective: 1, commando: 1, "simple-citizen": 2,
  });
});

test("Hannibal uses the exact requested Persian role names and deck", () => {
  const scenario = getScenario("hannibal")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "هانیبال", "مافیای سایه", "طرفدار", "کارآگاه", "انتقام جو",
    "قهرمان", "پزشک", "معمار", "شهروند ساده",
  ]);
  assert.deepEqual(counts(scenario.deck), {
    godfather: 1, "shadow-mafia": 1, fan: 1, detective: 1, avenger: 1,
    hero: 1, doctor: 1, architect: 1, "simple-citizen": 2,
  });
});

test("Mythic has the exact 12-card role composition", () => {
  const scenario = getScenario("mythic")!;
  assert.deepEqual(scenario.roles.map((item) => item.nameFa), [
    "کانسورت", "نینجا", "گادفادر", "تروریست", "بادیگارد",
    "دیتکتیو", "دکتر", "اسنایپر", "شهروند ساده",
  ]);
  assert.equal(scenario.deck.length, 12);
  assert.deepEqual(counts(scenario.deck), {
    concert: 1, ninja: 1, godfather: 1, terrorist: 1,
    bodyguard: 1, detective: 1, doctor: 1, sniper: 1, "simple-citizen": 4,
  });
});

test("Dentist has the exact title and 12-card role composition including one independent", () => {
  const scenario = getScenario("dentist")!;
  assert.equal(scenario.nameFa, "دنتیست");
  assert.deepEqual(scenario.roles.map((item) => [item.nameFa, item.team]), [
    ["گادفادر", "mafia"], ["چرچیل", "mafia"], ["دکستر", "mafia"],
    ["کارآگاه", "citizen"], ["اسنایپر", "citizen"], ["پزشک", "citizen"],
    ["شهروند ساده", "citizen"], ["محافظ", "citizen"], ["تفنگ‌دار", "citizen"],
    ["دنتیست", "independent"],
  ]);
  assert.equal(scenario.deck.length, 12);
  assert.deepEqual(counts(scenario.deck), {
    godfather: 1, churchill: 1, dexter: 1, detective: 1, sniper: 1,
    doctor: 1, "simple-citizen": 3, protector: 1, rifleman: 1, dentist: 1,
  });
});

test("12-player scenarios distribute every card and preserve a Target Godfather handoff", () => {
  const players12 = Array.from({ length: 12 }, (_, index) => ({
    id: `player-${index + 1}`,
    name: `بازیکن ${index + 1}`,
  }));

  for (const scenarioId of ["mythic", "dentist"]) {
    const scenario = getScenario(scenarioId)!;
    const assignments = createAssignments(scenario, players12);
    assert.equal(assignments.length, 12);
    assert.deepEqual(counts(assignments.map((item) => item.role.id)), counts(scenario.deck));
  }

  const dentist = getScenario("dentist")!;
  const handoff = {
    scenarioId: "dentist",
    reservedPlayerIndex: 7,
    reservedRoleId: "godfather" as const,
  };
  const handedOff = createAssignments(dentist, players12, handoff);
  assert.equal(handedOff[7]!.role.id, "godfather");
  assert.deepEqual(counts(handedOff.map((item) => item.role.id)), counts(dentist.deck));
});

test("Target handoff reserves the same player as Hannibal in the Hannibal scenario", () => {
  const scenario = getScenario("hannibal")!;
  const handoff = { scenarioId: "hannibal", reservedPlayerIndex: 6, reservedRoleId: "godfather" as const };
  const assignments = createAssignments(scenario, players, handoff);
  assert.equal(assignments[6]!.role.nameFa, "هانیبال");
  assert.deepEqual(counts(assignments.map((item) => item.role.id)), counts(scenario.deck));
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

test("scenario decks preserve each scenario's specified team totals", () => {
  for (const scenario of SCENARIOS.filter((item) => item.id !== "target")) {
    const rolesById = new Map(scenario.roles.map((item) => [item.id, item]));
    const mafia = scenario.deck.filter((id) => rolesById.get(id)?.team === "mafia").length;
    const citizens = scenario.deck.filter((id) => rolesById.get(id)?.team === "citizen").length;
    const independent = scenario.deck.filter((id) => rolesById.get(id)?.team === "independent").length;

    if (scenario.id === "mythic") {
      assert.equal(mafia, 4);
      assert.equal(citizens, 8);
      assert.equal(independent, 0);
    } else if (scenario.id === "dentist") {
      assert.equal(mafia, 3);
      assert.equal(citizens, 8);
      assert.equal(independent, 1);
    } else if (scenario.id === "hannibal") {
      assert.equal(mafia, 2);
      assert.equal(citizens, 7);
      assert.equal(independent, 1);
    } else {
      assert.equal(mafia, 3, `${scenario.nameFa} Mafia count`);
      assert.equal(citizens, 7, `${scenario.nameFa} Citizen count`);
      assert.equal(independent, 0);
    }
  }
});

test("Classic deck keeps its current composition", () => {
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

test("mixed-team scenarios are shuffled as one deck, not grouped by team", () => {
  const scenario = getScenario("dentist")!;
  const rolesById = new Map(scenario.roles.map((role) => [role.id, role.team]));
  let state = 0x6d2b79f5;
  const seededCrypto = {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (!(array instanceof Uint32Array)) throw new Error("Expected Uint32Array");
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      array[0] = state;
      return array;
    },
  } as Crypto;

  let sawInterleavedTeams = false;
  const distinctDeals = new Set<string>();
  for (let deal = 0; deal < 32; deal += 1) {
    const shuffled = buildGameDeck(scenario, seededCrypto);
    assert.deepEqual(counts(shuffled), counts(scenario.deck));
    distinctDeals.add(shuffled.join("|"));

    const teams = shuffled.map((roleId) => rolesById.get(roleId));
    let teamRuns = 1;
    for (let index = 1; index < teams.length; index += 1) {
      if (teams[index] !== teams[index - 1]) teamRuns += 1;
    }
    if (teamRuns > 3) sawInterleavedTeams = true;
  }

  assert.ok(sawInterleavedTeams, "mafia, citizen, and independent roles should be interleaved by whole-deck shuffling");
  assert.ok(distinctDeals.size > 1, "successive deals should produce different role arrangements");
});

test("a new deal cannot repeat the previous complete role arrangement", () => {
  const scenario = getScenario("negotiator")!;
  let randomWord = 0;
  const changingCrypto = {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (!(array instanceof Uint32Array)) throw new Error("Expected Uint32Array");
      array[0] = randomWord++;
      return array;
    },
  } as Crypto;
  const first = createAssignments(scenario, players, null, changingCrypto);
  const previous = first.map((assignment) => assignment.role.id);
  const second = createAssignments(scenario, players, null, changingCrypto, previous);
  assert.notDeepEqual(second.map((assignment) => assignment.role.id), previous);
  assert.deepEqual(counts(second.map((assignment) => assignment.role.id)), counts(scenario.deck));
});

test("normal distribution gives each player one role from the exact deck", () => {
  const scenario = getScenario("negotiator")!;
  const assignments = createAssignments(scenario, players);
  assert.equal(assignments.length, 10);
  assert.deepEqual(counts(assignments.map((assignment) => assignment.role.id)), counts(scenario.deck));
  assert.equal(new Set(assignments.map((assignment) => assignment.playerId)).size, 10);
});

test("handoff can reserve Godfather at every player position in a supported scenario", () => {
  const scenario = getScenario("bazpors")!;
  for (let reservedPlayerIndex = 0; reservedPlayerIndex < 10; reservedPlayerIndex += 1) {
    const handoff = { scenarioId: "bazpors", reservedPlayerIndex, reservedRoleId: "godfather" as const };
    const assignments = createAssignments(scenario, players, handoff);
    assert.equal(assignments.length, 10);
    assert.equal(assignments[reservedPlayerIndex]!.role.id, "godfather");
    assert.deepEqual(counts(assignments.map((assignment) => assignment.role.id)), counts(scenario.deck));
  }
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

test("assignment rejects a roster with the wrong size or duplicate player IDs", () => {
  const scenario = getScenario("classic")!;
  assert.throws(() => createAssignments(scenario, players.slice(0, 9)));
  const duplicateIds = players.map((player, index) => index === 9 ? { ...player, id: players[0]!.id } : player);
  assert.throws(() => createAssignments(scenario, duplicateIds));

  const mythic = getScenario("mythic")!;
  const players12 = Array.from({ length: 12 }, (_, index) => ({
    id: `player-${index + 1}`,
    name: `بازیکن ${index + 1}`,
  }));
  assert.throws(() => createAssignments(mythic, players12.slice(0, 10)));
});


test("every scenario and every supported player-count option distributes the exact configured deck", () => {
  for (const scenario of SCENARIOS) {
    for (const option of getScenarioDeckOptions(scenario)) {
      const selectedScenario = { ...scenario, deck: option.deck };
      const roster = Array.from({ length: option.playerCount }, (_, index) => ({
        id: `player-${index + 1}`,
        name: `بازیکن ${index + 1}`,
      }));
      const assignments = createAssignments(selectedScenario, roster);
      const assignedRoleIds = assignments.map((item) => item.role.id);

      assert.equal(assignments.length, option.playerCount, `${scenario.id} / ${option.playerCount} players`);
      assert.equal(new Set(assignments.map((item) => item.playerId)).size, option.playerCount);
      assert.deepEqual(counts(assignedRoleIds), counts(option.deck), `${scenario.id} role multiset`);
      assert.doesNotThrow(() => validateRoleOrder(selectedScenario, assignedRoleIds));
    }
  }
});

test("each supported scenario preserves the Target Godfather handoff position", () => {
  for (const scenario of SCENARIOS.filter((item) => item.id !== "target" && item.deck.includes("godfather"))) {
    for (const option of getScenarioDeckOptions(scenario)) {
      const selectedScenario = { ...scenario, deck: option.deck };
      const roster = Array.from({ length: option.playerCount }, (_, index) => ({
        id: `player-${index + 1}`,
        name: `بازیکن ${index + 1}`,
      }));
      const reservedPlayerIndex = Math.min(4, option.playerCount - 1);
      const handoff = {
        scenarioId: scenario.id,
        reservedPlayerIndex,
        reservedRoleId: "godfather" as const,
      };
      const assignments = createAssignments(selectedScenario, roster, handoff);

      assert.equal(assignments[reservedPlayerIndex]!.role.id, "godfather");
      assert.deepEqual(counts(assignments.map((item) => item.role.id)), counts(option.deck));
    }
  }
});

test("server role orders are converted only when they match the full configured deck", () => {
  const scenario = getScenario("negotiator")!;
  const validOrder = [...scenario.deck];
  const assignments = createAssignmentsFromRoleOrder(scenario, players, validOrder);
  assert.equal(assignments.length, scenario.deck.length);
  assert.deepEqual(counts(assignments.map((item) => item.role.id)), counts(scenario.deck));

  assert.throws(() => validateRoleOrder(scenario, validOrder.slice(1)));
  assert.throws(() => validateRoleOrder(scenario, [...validOrder.slice(1), "missing-role"]));
  assert.throws(() => validateRoleOrder(scenario, [...validOrder.slice(1), "godfather"]));
  assert.throws(() => validateRoleOrder(scenario, validOrder, 0));
  assert.throws(() => createAssignmentsFromRoleOrder(scenario, players.slice(0, 9), validOrder));
});

test("cryptographic randomness fails closed when Web Crypto is unavailable", () => {
  assert.throws(
    () => secureRandomInt(2, {} as Crypto),
    /مولد تصادفی امن/,
  );
  assert.throws(
    () => secureShuffle(["one", "two"], {} as Crypto),
    /مولد تصادفی امن/,
  );
});
