import { del, list, put } from "@vercel/blob";
import { cache } from "react";
import { SCENARIOS, type AppContentConfig, type ScenarioConfig } from "@/lib/scenarios";

const CONFIG_PATH = "admin/site-config.json";
const CONFIG_CACHE_TTL_MS = 10_000;

let processConfigCache: { config: AppContentConfig; expiresAt: number } | null = null;

function rememberAppConfig(config: AppContentConfig): AppContentConfig {
  processConfigCache = {
    config: structuredClone(config),
    expiresAt: Date.now() + CONFIG_CACHE_TTL_MS,
  };
  return structuredClone(config);
}

export function defaultAppConfig(): AppContentConfig {
  return {
    scenarios: SCENARIOS.map((scenario) => ({
      ...scenario,
      enabled: scenario.enabled ?? true,
      roles: scenario.roles.map((item) => ({ ...item })),
      deck: [...scenario.deck],
    })),
    roleImages: {},
    scenarioImages: {},
  };
}

export function validateAppConfig(input: unknown): AppContentConfig {
  if (!input || typeof input !== "object") throw new Error("ساختار تنظیمات معتبر نیست.");
  const source = input as Partial<AppContentConfig>;
  if (!Array.isArray(source.scenarios) || source.scenarios.length < 1 || source.scenarios.length > 30) {
    throw new Error("تعداد سناریوها باید بین ۱ تا ۳۰ باشد.");
  }

  const scenarioIds = new Set<string>();
  const scenarios: ScenarioConfig[] = source.scenarios.map((raw) => {
    if (!raw || typeof raw !== "object") throw new Error("اطلاعات یک سناریو معتبر نیست.");
    const scenario = raw as ScenarioConfig;
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(scenario.id) || scenarioIds.has(scenario.id)) {
      throw new Error("شناسهٔ سناریو باید انگلیسی، یکتا و بدون فاصله باشد.");
    }
    scenarioIds.add(scenario.id);
    if (typeof scenario.nameFa !== "string" || !scenario.nameFa.trim() || scenario.nameFa.length > 60) {
      throw new Error("نام فارسی سناریو معتبر نیست.");
    }
    if (typeof scenario.nameEn !== "string" || !scenario.nameEn.trim() || scenario.nameEn.length > 60) {
      throw new Error("نام انگلیسی سناریو معتبر نیست.");
    }
    if (typeof scenario.description !== "string" || scenario.description.length > 180) {
      throw new Error("توضیحات سناریو معتبر نیست.");
    }
    if (!Array.isArray(scenario.roles) || scenario.roles.length < 1 || scenario.roles.length > 40) {
      throw new Error("هر سناریو باید حداقل یک نقش داشته باشد.");
    }
    if (!Array.isArray(scenario.deck) || scenario.deck.length < 10 || scenario.deck.length > 20) {
      throw new Error("ترکیب هر سناریو باید بین ۱۰ تا ۲۰ کارت داشته باشد.");
    }

    const roleIds = new Set<string>();
    const roles = scenario.roles.map((item) => {
      if (!item || typeof item !== "object") throw new Error("تعریف یک نقش معتبر نیست.");
      if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(item.id) || roleIds.has(item.id)) {
        throw new Error("شناسهٔ نقش باید انگلیسی و در همان سناریو یکتا باشد.");
      }
      roleIds.add(item.id);
      if (typeof item.nameFa !== "string" || !item.nameFa.trim() || item.nameFa.length > 60) {
        throw new Error("نام نقش معتبر نیست.");
      }
      if (item.team !== "mafia" && item.team !== "citizen" && item.team !== "independent") {
        throw new Error("تیم هر نقش معتبر نیست.");
      }
      return { id: item.id, nameFa: item.nameFa.trim(), team: item.team };
    });

    if (scenario.deck.some((id) => typeof id !== "string" || !roleIds.has(id))) {
      throw new Error(`در سناریوی «${scenario.nameFa}» کارت تعریف‌نشده وجود دارد.`);
    }
    if (scenario.enabled !== undefined && typeof scenario.enabled !== "boolean") {
      throw new Error("وضعیت نمایش سناریو معتبر نیست.");
    }

    if (scenario.id === "target") {
      const byId = new Map(roles.map((item) => [item.id, item]));
      const godfatherCount = scenario.deck.filter((id) => id === "godfather").length;
      const citizenCount = scenario.deck.filter((id) => id === "simple-citizen").length;
      if (scenario.deck.length !== 10 || godfatherCount !== 1 || citizenCount !== 9 ||
          byId.get("godfather")?.team !== "mafia" ||
          byId.get("simple-citizen")?.team !== "citizen") {
        throw new Error("تارگت باید دقیقاً ۱ پدرخوانده و ۹ شهروند ساده داشته باشد.");
      }
    }

    return {
      id: scenario.id,
      nameFa: scenario.nameFa.trim(),
      nameEn: scenario.nameEn.trim(),
      description: scenario.description.trim(),
      roles,
      deck: [...scenario.deck],
      enabled: scenario.enabled ?? true,
    };
  });

  if (!scenarioIds.has("target")) throw new Error("سناریوی اصلی تارگت نباید حذف شود.");

  const roleImages: Record<string, string> = {};
  if (source.roleImages && typeof source.roleImages === "object" && !Array.isArray(source.roleImages)) {
    for (const [key, value] of Object.entries(source.roleImages)) {
      if (typeof value !== "string" || !value.startsWith("https://")) continue;
      roleImages[key] = value;
    }
  }

  const scenarioImages: Record<string, string> = {};
  if (source.scenarioImages && typeof source.scenarioImages === "object" && !Array.isArray(source.scenarioImages)) {
    for (const [scenarioId, value] of Object.entries(source.scenarioImages)) {
      if (scenarioIds.has(scenarioId) && typeof value === "string" && value.startsWith("https://")) {
        scenarioImages[scenarioId] = value;
      }
    }
  }

  const hiddenRoleBackgroundImage =
    typeof source.hiddenRoleBackgroundImage === "string" && source.hiddenRoleBackgroundImage.startsWith("https://")
      ? source.hiddenRoleBackgroundImage
      : undefined;
  const siteBannerImage =
    typeof source.siteBannerImage === "string" && source.siteBannerImage.startsWith("https://")
      ? source.siteBannerImage
      : undefined;
  const siteBackgroundImage =
    typeof source.siteBackgroundImage === "string" && source.siteBackgroundImage.startsWith("https://")
      ? source.siteBackgroundImage
      : undefined;

  return {
    scenarios,
    roleImages,
    scenarioImages,
    ...(hiddenRoleBackgroundImage ? { hiddenRoleBackgroundImage } : {}),
    ...(siteBannerImage ? { siteBannerImage } : {}),
    ...(siteBackgroundImage ? { siteBackgroundImage } : {}),
  };
}

async function readAppConfigImpl(): Promise<AppContentConfig> {
  const now = Date.now();
  if (processConfigCache && processConfigCache.expiresAt > now) {
    return structuredClone(processConfigCache.config);
  }
  processConfigCache = null;

  const fallback = defaultAppConfig();
  if (!process.env.BLOB_READ_WRITE_TOKEN) return fallback;

  try {
    const { blobs } = await list({ prefix: CONFIG_PATH, limit: 1 });
    const blob = blobs.find((item) => item.pathname === CONFIG_PATH);
    if (!blob) return fallback;
    const response = await fetch(blob.url, { cache: "no-store" });
    if (!response.ok) return fallback;
    const storedConfig = validateAppConfig(await response.json());
    const additions = SCENARIOS.filter(
      (scenario) =>
        (scenario.id === "mythic" || scenario.id === "dentist") &&
        !storedConfig.scenarios.some((stored) => stored.id === scenario.id),
    );
    const normalizedScenarios = storedConfig.scenarios.map((scenario) => {
      let normalized = scenario;
      if (normalized.id === "dentist" && normalized.nameFa !== "دنتیست") {
        normalized = { ...normalized, nameFa: "دنتیست" };
      }
      if (normalized.id === "mythic") {
        const concertRole = normalized.roles.find((item) => item.id === "concert");
        if (concertRole && concertRole.nameFa !== "کانسورت") {
          normalized = {
            ...normalized,
            roles: normalized.roles.map((item) =>
              item.id === "concert" ? { ...item, nameFa: "کانسورت" } : item,
            ),
          };
        }
      }
      if (normalized.id === "bazpors") {
        const sourceBazpors = SCENARIOS.find((item) => item.id === "bazpors");
        const missingRoles = sourceBazpors?.roles.filter(
          (role) => (role.id === "simple-mafia" || role.id === "sniper") &&
            !normalized.roles.some((savedRole) => savedRole.id === role.id),
        ) ?? [];
        if (missingRoles.length > 0) {
          normalized = { ...normalized, roles: [...normalized.roles, ...missingRoles] };
        }
        if (normalized.description === "۳ مافیا · ۷ شهروند") {
          normalized = { ...normalized, description: "۱۰، ۱۲ یا ۱۳ بازیکن" };
        }
      }
      return normalized;
    });
    const catalogueNeedsMigration = normalizedScenarios.some(
      (scenario, index) => scenario !== storedConfig.scenarios[index],
    );
    const migratedRoleImages = { ...storedConfig.roleImages };
    const oldConcertImageKey = "concert::کانسرت";
    const newConcertImageKey = "concert::کانسورت";
    const roleImageNeedsMigration = Object.prototype.hasOwnProperty.call(migratedRoleImages, oldConcertImageKey);
    if (roleImageNeedsMigration) {
      if (!migratedRoleImages[newConcertImageKey]) {
        migratedRoleImages[newConcertImageKey] = migratedRoleImages[oldConcertImageKey]!;
      }
      delete migratedRoleImages[oldConcertImageKey];
    }
    if (additions.length === 0 && !catalogueNeedsMigration && !roleImageNeedsMigration) {
      return rememberAppConfig(storedConfig);
    }

    const migratedConfig: AppContentConfig = {
      ...storedConfig,
      roleImages: migratedRoleImages,
      scenarios: [
        ...normalizedScenarios,
        ...additions.map((scenario) => ({
          ...scenario,
          enabled: true,
          roles: scenario.roles.map((item) => ({ ...item })),
          deck: [...scenario.deck],
        })),
      ],
    };

    // Persist the one-time catalogue migration so deleted scenarios stay deleted.
    try {
      await put(CONFIG_PATH, JSON.stringify(migratedConfig), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json; charset=utf-8",
        cacheControlMaxAge: 60,
      });
    } catch {
      // The new scenarios remain available for this request even if migration persistence fails.
    }
    return rememberAppConfig(migratedConfig);
  } catch {
    return fallback;
  }
}

export const readAppConfig = cache(readAppConfigImpl);

export async function writeAppConfig(input: unknown): Promise<AppContentConfig> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("ذخیره‌سازی فایل هنوز فعال نشده است.");
  const config = validateAppConfig(input);
  await put(CONFIG_PATH, JSON.stringify(config), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json; charset=utf-8",
    cacheControlMaxAge: 60,
  });
  return rememberAppConfig(config);
}

export async function deleteOldRoleImage(url: string | undefined): Promise<void> {
  if (!url || !url.startsWith("https://")) return;
  try { await del(url); } catch { /* A stale image URL should not block an admin save. */ }
}