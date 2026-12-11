export type Team = "mafia" | "citizen" | "independent";

export interface RoleDefinition {
  id: string;
  nameFa: string;
  team: Team;
}

export interface ScenarioConfig {
  id: string;
  nameFa: string;
  nameEn: string;
  description: string;
  roles: RoleDefinition[];
  deck: string[];
  enabled?: boolean;
}

export type GameTheme = "obsidian" | "midnight" | "garnet";

export interface GameExperienceConfig {
  theme: GameTheme;
  phase4ScenarioIds: string[];
}

export interface AppContentConfig {
  scenarios: ScenarioConfig[];
  roleImages: Record<string, string>;
  scenarioImages: Record<string, string>;
  hiddenRoleBackgroundImage?: string;
  siteBannerImage?: string;
  siteBackgroundImage?: string;
  disabledRoleImages?: string[];
  experience?: GameExperienceConfig;
}

const role = (id: string, nameFa: string, team: Team): RoleDefinition => ({ id, nameFa, team });

export function getRoleImageKey(item: Pick<RoleDefinition, "id" | "nameFa">): string {
  // Hannibal has its own character artwork even though the game logic reuses
  // the godfather ID for the leader handoff mechanics.
  if (item.id === "godfather" && item.nameFa.trim() === "هانیبال") return "hannibal";

  // "محافظ" and "بادیگارد" are the same role across Representative,
  // Mythic, and Dentist. Keep the scenario role IDs intact, but share artwork.
  if (item.id === "protector" || item.id === "bodyguard") return "bodyguard";

  // All other copies of a role share one image across every scenario.
  return item.id;
}

export const TARGET_HANDOFF_KEY = "naghshyar.target-handoff.v2";

export interface TargetHandoff {
  scenarioId: string;
  reservedPlayerIndex: number;
  reservedRoleId: "godfather";
}

export const TARGET_DECK = [
  "godfather",
  ...Array.from({ length: 9 }, () => "simple-citizen"),
];

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: "negotiator",
    nameFa: "مذاکره‌کننده",
    nameEn: "Negotiator",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("negotiator", "مذاکره‌کننده", "mafia"),
      role("godfather", "رئیس مافیا", "mafia"),
      role("simple-mafia", "مافیا ساده", "mafia"),
      role("journalist", "خبرنگار", "citizen"),
      role("sniper", "تک‌تیرانداز", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("detective", "کارآگاه", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
      role("armored", "زره‌پوش", "citizen"),
    ],
    deck: [
      "negotiator", "godfather", "simple-mafia", "journalist", "sniper",
      "doctor", "detective", "simple-citizen", "simple-citizen", "armored",
    ],
  },
  {
    id: "bazpors",
    nameFa: "بازپرس",
    nameEn: "Interrogator",
    description: "۱۰، ۱۲ یا ۱۳ بازیکن",
    roles: [
      role("detective", "کارآگاه", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("researcher", "محقق", "citizen"),
      role("roointan", "رویین‌تن", "citizen"),
      role("bazpors", "بازپرس", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
      role("simple-mafia", "مافیا ساده", "mafia"),
      role("sniper", "اسنایپر", "citizen"),
      role("godfather", "رئیس مافیا", "mafia"),
      role("nato", "ناتو", "mafia"),
      role("shayad", "شیاد", "mafia"),
    ],
    deck: [
      "godfather", "nato", "shayad", "detective", "doctor",
      "researcher", "bazpors", "roointan", "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "nomayandeh",
    nameFa: "نماینده",
    nameEn: "Representative",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("godfather", "گادفادر", "mafia"),
      role("hacker", "هکر", "mafia"),
      role("yaghi", "یاغی", "mafia"),
      role("simple-citizen", "شهروند ساده", "citizen"),
      role("guide", "راهنما", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("lawyer", "وکیل", "citizen"),
      role("bodyguard", "محافظ", "citizen"),
      role("minelayer", "مین‌گذار", "citizen"),
    ],
    deck: [
      "godfather", "hacker", "yaghi", "simple-citizen", "guide",
      "doctor", "lawyer", "bodyguard", "minelayer", "simple-citizen",
    ],
  },
  {
    id: "takavar",
    nameFa: "تکاور",
    nameEn: "Commando",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("hostage-taker", "گروگان گیر", "mafia"),
      role("godfather", "گادفادر", "mafia"),
      role("nato", "ناتو", "mafia"),
      role("rifleman", "تفنگدار", "citizen"),
      role("guard", "نگهبان", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("detective", "کارآگاه", "citizen"),
      role("commando", "تکاور", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "hostage-taker", "godfather", "nato", "rifleman", "guard",
      "doctor", "detective", "commando", "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "hannibal",
    nameFa: "هانیبال",
    nameEn: "Hannibal",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("godfather", "هانیبال", "mafia"),
      role("shadow-mafia", "مافیای سایه", "mafia"),
      role("fan", "طرفدار", "independent"),
      role("detective", "کارآگاه", "citizen"),
      role("avenger", "انتقام جو", "citizen"),
      role("hero", "قهرمان", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("architect", "معمار", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "godfather", "shadow-mafia", "fan", "detective", "avenger",
      "hero", "doctor", "architect", "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "mythic",
    nameFa: "میتیک",
    nameEn: "Mythic",
    description: "۴ مافیا · ۸ شهروند",
    roles: [
      role("concert", "کانسورت", "mafia"),
      role("ninja", "نینجا", "mafia"),
      role("godfather", "گادفادر", "mafia"),
      role("terrorist", "تروریست", "mafia"),
      role("bodyguard", "بادیگارد", "citizen"),
      role("detective", "دیتکتیو", "citizen"),
      role("doctor", "دکتر", "citizen"),
      role("sniper", "اسنایپر", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "concert", "ninja", "godfather", "terrorist",
      "bodyguard", "detective", "doctor", "sniper",
      "simple-citizen", "simple-citizen", "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "dentist",
    nameFa: "دنتیست",
    nameEn: "Dentist",
    description: "۳ مافیا · ۸ شهروند · ۱ مستقل",
    roles: [
      role("godfather", "گادفادر", "mafia"),
      role("churchill", "چرچیل", "mafia"),
      role("dexter", "دکستر", "mafia"),
      role("detective", "کارآگاه", "citizen"),
      role("sniper", "اسنایپر", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
      role("protector", "محافظ", "citizen"),
      role("rifleman", "تفنگ‌دار", "citizen"),
      role("dentist", "دنتیست", "independent"),
    ],
    deck: [
      "godfather", "churchill", "dexter",
      "detective", "sniper", "doctor",
      "simple-citizen", "simple-citizen", "simple-citizen",
      "protector", "rifleman", "dentist",
    ],
  },
  {
    id: "target",
    nameFa: "تارگت",
    nameEn: "Target",
    description: "۱۰ بازیکن · ۹ شهروند ساده · ۱ پدرخوانده با جایگاه کاملاً تصادفی",
    roles: [
      role("godfather", "پدرخوانده", "mafia"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: TARGET_DECK,
  },
  {
    id: "classic",
    nameFa: "کلاسیک",
    nameEn: "Classic 10",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("godfather", "پدرخوانده", "mafia"),
      role("simple-mafia", "مافیا ساده", "mafia"),
      role("terrorist", "تروریست", "mafia"),
      role("doctor", "پزشک", "citizen"),
      role("detective", "کارآگاه", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "godfather", "simple-mafia", "terrorist", "doctor", "detective",
      "simple-citizen", "simple-citizen", "simple-citizen", "simple-citizen", "simple-citizen",
    ],
  },
];

export const PLAYABLE_SCENARIOS = SCENARIOS.filter((scenario) => scenario.id !== "target");

export interface ScenarioDeckOption {
  playerCount: number;
  deck: string[];
  detail: string;
}

export function getScenarioDeckOptions(scenario: ScenarioConfig): ScenarioDeckOption[] {
  const current = { playerCount: scenario.deck.length, deck: [...scenario.deck], detail: "ترکیب فعلی" };
  if (scenario.id !== "bazpors" || scenario.deck.length !== 10) return [current];

  const rolesById = new Map(scenario.roles.map((item) => [item.id, item]));
  const simpleMafia = rolesById.get("simple-mafia");
  const sniper = rolesById.get("sniper");
  const simpleCitizen = rolesById.get("simple-citizen");
  if (!simpleMafia || !sniper || !simpleCitizen) return [current];

  const expandedDeck = [...scenario.deck, "simple-mafia", "sniper"];
  return [
    current,
    {
      playerCount: 12,
      deck: expandedDeck,
      detail: `+ ${simpleMafia.nameFa} · + ${sniper.nameFa}`,
    },
    {
      playerCount: 13,
      deck: [...expandedDeck, "simple-citizen"],
      detail: `+ ${simpleMafia.nameFa} · + ${sniper.nameFa} · + ${simpleCitizen.nameFa}`,
    },
  ];
}

export function getScenario(id: string): ScenarioConfig | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}