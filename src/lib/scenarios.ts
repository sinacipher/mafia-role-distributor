export type Team = "mafia" | "citizen";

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
}

const role = (id: string, nameFa: string, team: Team): RoleDefinition => ({ id, nameFa, team });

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
      role("simple-mafia", "مافیا ساده", "mafia"),
      role("godfather", "پدرخوانده", "mafia"),
      role("negotiator", "مذاکره‌کننده", "mafia"),
      role("detective", "کارآگاه", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("sniper", "تک‌تیرانداز", "citizen"),
      role("journalist", "خبرنگار", "citizen"),
      role("armored", "زره‌پوش", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "simple-mafia", "godfather", "negotiator", "detective", "doctor", "sniper", "journalist", "armored",
      "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "bazpors",
    nameFa: "بازپرس",
    nameEn: "Interrogator",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("godfather", "پدرخوانده", "mafia"),
      role("nato", "ناتو", "mafia"),
      role("shayad", "شاید", "mafia"),
      role("detective", "کارآگاه", "citizen"),
      role("doctor", "پزشک", "citizen"),
      role("hunter", "شکارچی", "citizen"),
      role("bazpors", "بازپرس", "citizen"),
      role("roointan", "روئین‌تن", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "godfather", "nato", "shayad", "detective", "doctor", "hunter", "bazpors", "roointan",
      "simple-citizen", "simple-citizen",
    ],
  },
  {
    id: "nomayandeh",
    nameFa: "نماینده",
    nameEn: "Representative",
    description: "۳ مافیا · ۷ شهروند",
    roles: [
      role("godfather", "پدرخوانده", "mafia"),
      role("hacker", "هکر", "mafia"),
      role("yaghi", "یاغی", "mafia"),
      role("doctor", "پزشک", "citizen"),
      role("lawyer", "وکیل", "citizen"),
      role("bodyguard", "محافظ", "citizen"),
      role("minelayer", "مین‌گذار", "citizen"),
      role("guide", "راهنما", "citizen"),
      role("simple-citizen", "شهروند ساده", "citizen"),
    ],
    deck: [
      "godfather", "hacker", "yaghi", "doctor", "lawyer", "bodyguard", "minelayer", "guide",
      "simple-citizen", "simple-citizen",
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

export function getScenario(id: string): ScenarioConfig | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}
