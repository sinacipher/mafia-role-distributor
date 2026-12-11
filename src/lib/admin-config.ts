import { createHash } from "node:crypto";
import { cache } from "react";
import { getRoleImageKey, SCENARIOS, type AppContentConfig, type ScenarioConfig } from "@/lib/scenarios";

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
    disabledRoleImages: [],
    experience: { theme: "obsidian", phase4ScenarioIds: SCENARIOS.map((scenario) => scenario.id) },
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

  const rawRoleImages: Record<string, string> = {};
  if (source.roleImages && typeof source.roleImages === "object" && !Array.isArray(source.roleImages)) {
    for (const [key, value] of Object.entries(source.roleImages)) {
      if (typeof value === "string" && value.startsWith("https://")) rawRoleImages[key] = value;
    }
  }

  // Convert the previous scenario-specific keys (for example
  // "godfather::رئیس مافیا") into one shared key ("godfather").
  const legacyRoleImageKeys = new Map<string, string>();
  for (const scenario of scenarios) {
    for (const role of scenario.roles) {
      legacyRoleImageKeys.set(`${role.id}::${role.nameFa}`, getRoleImageKey(role));
    }
  }
  // Also migrate a canonical image saved under the former standalone ID.
  legacyRoleImageKeys.set("protector", "bodyguard");

  const roleImages: Record<string, string> = {};
  // Keep already-canonical keys and custom role identities first.
  for (const [key, value] of Object.entries(rawRoleImages)) {
    if (!legacyRoleImageKeys.has(key) && !key.includes("::")) roleImages[key] = value;
  }
  // Migrate old keys without overwriting an image already saved to the shared key.
  for (const [legacyKey, canonicalKey] of legacyRoleImageKeys) {
    const value = rawRoleImages[legacyKey];
    if (value && !roleImages[canonicalKey]) roleImages[canonicalKey] = value;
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
  const disabledRoleImages = Array.isArray(source.disabledRoleImages)
    ? [...new Set(source.disabledRoleImages
        .filter((key): key is string => typeof key === "string" && key.length <= 160)
        .map((key) => legacyRoleImageKeys.get(key) ?? (key.includes("::") ? "" : key))
        .filter(Boolean))]
    : [];
  const rawExperience = source.experience && typeof source.experience === "object"
    ? source.experience
    : undefined;
  const theme = rawExperience?.theme === "midnight" || rawExperience?.theme === "garnet"
    ? rawExperience.theme
    : "obsidian";
  const configuredPhase4Ids = Array.isArray(rawExperience?.phase4ScenarioIds)
    ? [...new Set(rawExperience.phase4ScenarioIds.filter(
        (id): id is string => typeof id === "string" && scenarioIds.has(id),
      ))]
    : null;
  // Upgrade the former one-scenario default once; explicit Admin selections remain respected.
  const phase4ScenarioIds = configuredPhase4Ids === null ||
    (configuredPhase4Ids.length === 1 && configuredPhase4Ids[0] === "negotiator")
    ? scenarios.map((scenario) => scenario.id)
    : configuredPhase4Ids;

  return {
    scenarios,
    roleImages,
    scenarioImages,
    experience: { theme, phase4ScenarioIds },
    ...(hiddenRoleBackgroundImage ? { hiddenRoleBackgroundImage } : {}),
    ...(siteBannerImage ? { siteBannerImage } : {}),
    ...(siteBackgroundImage ? { siteBackgroundImage } : {}),
    disabledRoleImages,
  };
}



const CLOUDINARY_CONFIG_PUBLIC_ID = "rb-app-data/site-config.json";
const CLOUDINARY_ASSET_FOLDER = "rb-role-assets";
const CLOUDINARY_ASSET_CACHE_MS = 5 * 60 * 1000;

type CloudinaryAsset = {
  public_id: string;
  secure_url?: string;
  created_at?: string;
  display_name?: string;
};

type CloudinaryCredentials = {
  cloudName: string;
  authorization: string;
};

let cloudinaryAssetCache: { assets: CloudinaryAsset[]; expiresAt: number } | null = null;

function getCloudinaryCredentials(): CloudinaryCredentials | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return {
    cloudName,
    authorization: "Basic " + Buffer.from(apiKey + ":" + apiSecret).toString("base64"),
  };
}

function cloudinaryApiUrl(credentials: CloudinaryCredentials, path: string): string {
  return "https://api.cloudinary.com/v1_1/" + credentials.cloudName + "/" + path.replace(/^\/+/, "");
}

async function uploadCloudinaryRawConfig(config: AppContentConfig): Promise<void> {
  const credentials = getCloudinaryCredentials();
  if (!credentials) {
    throw new Error("Cloudinary متصل نیست. سه متغیر CLOUDINARY_CLOUD_NAME، CLOUDINARY_API_KEY و CLOUDINARY_API_SECRET را در Vercel بررسی کنید.");
  }

  const form = new FormData();
  form.set("file", new Blob([JSON.stringify(config)], { type: "application/json" }), "site-config.json");
  form.set("public_id", CLOUDINARY_CONFIG_PUBLIC_ID);
  form.set("asset_folder", "rb-app-data");
  form.set("overwrite", "true");
  form.set("invalidate", "true");

  const response = await fetch(cloudinaryApiUrl(credentials, "raw/upload"), {
    method: "POST",
    headers: { Authorization: credentials.authorization },
    body: form,
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({})) as { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(result.error?.message || "Cloudinary config save failed (" + response.status + ").");
  }
}

async function readCloudinaryRawConfig(): Promise<AppContentConfig | null> {
  const credentials = getCloudinaryCredentials();
  if (!credentials) return null;

  const params = new URLSearchParams({
    prefix: CLOUDINARY_CONFIG_PUBLIC_ID,
    max_results: "5",
  });
  const response = await fetch(
    cloudinaryApiUrl(credentials, "resources/raw/upload?" + params.toString()),
    { headers: { Authorization: credentials.authorization }, cache: "no-store" },
  );
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(result.error?.message || "Cloudinary config lookup failed (" + response.status + ").");
  }

  const result = await response.json() as {
    resources?: Array<{ public_id?: string; secure_url?: string }>;
  };
  const asset = result.resources?.find((item) => item.public_id === CLOUDINARY_CONFIG_PUBLIC_ID);
  if (!asset?.secure_url) return null;

  const fileResponse = await fetch(asset.secure_url, { cache: "no-store" });
  if (!fileResponse.ok) {
    throw new Error("Cloudinary config download failed (" + fileResponse.status + ").");
  }
  return validateAppConfig(await fileResponse.json());
}

async function fetchCloudinaryAssetPages(
  credentials: CloudinaryCredentials,
  endpoint: string,
  initialParams: Record<string, string>,
): Promise<CloudinaryAsset[]> {
  const all: CloudinaryAsset[] = [];
  let nextCursor: string | undefined;
  do {
    const params = new URLSearchParams({ ...initialParams, max_results: "500" });
    if (nextCursor) params.set("next_cursor", nextCursor);
    const response = await fetch(
      cloudinaryApiUrl(credentials, endpoint + "?" + params.toString()),
      { headers: { Authorization: credentials.authorization }, cache: "no-store" },
    );
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: { message?: string } };
      throw new Error(result.error?.message || "Cloudinary asset list failed (" + response.status + ").");
    }
    const result = await response.json() as {
      resources?: CloudinaryAsset[];
      next_cursor?: string | null;
    };
    all.push(...(result.resources ?? []));
    nextCursor = result.next_cursor ?? undefined;
  } while (nextCursor && all.length < 1500);
  return all;
}

async function listCloudinaryRoleAssets(): Promise<CloudinaryAsset[]> {
  if (cloudinaryAssetCache && cloudinaryAssetCache.expiresAt > Date.now()) {
    return cloudinaryAssetCache.assets;
  }

  const credentials = getCloudinaryCredentials();
  if (!credentials) return [];

  let assets: CloudinaryAsset[] = [];
  try {
    assets = await fetchCloudinaryAssetPages(
      credentials,
      "resources/by_asset_folder",
      { asset_folder: CLOUDINARY_ASSET_FOLDER, direction: "desc" },
    );
  } catch {
    try {
      assets = await fetchCloudinaryAssetPages(
        credentials,
        "resources/image/upload",
        { prefix: CLOUDINARY_ASSET_FOLDER + "/" },
      );
    } catch (error) {
      console.error("Cloudinary role image lookup failed:", error);
      assets = [];
    }
  }

  cloudinaryAssetCache = { assets, expiresAt: Date.now() + CLOUDINARY_ASSET_CACHE_MS };
  return assets;
}

function normalizeImageName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\.[a-z0-9]{2,8}$/i, "")
    .replace(/\s*\(\d+\)$/, "")
    .replace(/(?:[_\s-]+\d+)$/, "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/^نقش/, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]/g, "");
}

const ROLE_IMAGE_ALIASES: Record<string, string[]> = {
  "godfather": ["پدرخوانده", "رئیس مافیا", "گادفادر", "گاد فادر"],
  "simple-citizen": ["شهروند ساده", "شهروند معمولی", "simple citizen"],
  "simple-mafia": ["مافیا ساده", "مافیای ساده", "simple mafia"],
  "doctor": ["پزشک", "دکتر"],
  "detective": ["کارآگاه", "دیتکتیو", "کار اگاه"],
  "sniper": ["اسنایپر", "تک تیرانداز", "تک‌تیرانداز"],
  "journalist": ["خبرنگار"],
  "armored": ["زره پوش", "زره‌پوش"],
  "negotiator": ["مذاکره کننده", "مذاکره‌کننده"],
  "nato": ["ناتو"],
  "bazpors": ["بازپرس"],
  "researcher": ["محقق"],
  "roointan": ["رویین تن", "رویین‌تن"],
  "shayad": ["شیاد"],
  "hostage-taker": ["گروگان گیر", "گروگان‌گیر"],
  "rifleman": ["تفنگدار", "تفنگ‌دار"],
  "guard": ["نگهبان"],
  "commando": ["تکاور"],
  "hacker": ["هکر"],
  "yaghi": ["یاغی"],
  "guide": ["راهنما"],
  "lawyer": ["وکیل"],
  "bodyguard": ["محافظ", "بادیگارد", "bodyguard", "protector"],
  "protector": ["محافظ", "بادیگارد", "bodyguard", "protector"],
  "minelayer": ["مین گذار", "مین‌گذار"],
  "shadow-mafia": ["مافیای سایه", "مافیا سایه"],
  "avenger": ["انتقام جو", "انتقام‌جو"],
  "hero": ["قهرمان"],
  "architect": ["معمار"],
  "concert": ["کانسورت", "کانسرت"],
  "ninja": ["نینجا"],
  "terrorist": ["تروریست"],
  "churchill": ["چرچیل"],
  "dexter": ["دکستر"],
  "dentist": ["دنتیست"],
  "fan": ["طرفدار"],
};

function matchCloudinaryRoleImages(
  scenarios: ScenarioConfig[],
  assets: CloudinaryAsset[],
  disabledRoleImages: string[],
): Record<string, string> {
  const disabled = new Set(disabledRoleImages);
  const preparedAssets = assets
    .filter((asset) => typeof asset.secure_url === "string" && asset.secure_url.startsWith("https://"))
    .map((asset) => ({
      ...asset,
      names: [asset.display_name ?? "", asset.public_id.split("/").pop() ?? ""]
        .map(normalizeImageName)
        .filter(Boolean),
    }))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));

  const mapped: Record<string, string> = {};
  const seenKeys = new Set<string>();

  for (const scenario of scenarios) {
    for (const role of scenario.roles) {
      const key = getRoleImageKey(role);
      if (seenKeys.has(key) || disabled.has(key)) continue;
      seenKeys.add(key);

      const isHannibalCharacter = role.id === "godfather" && role.nameFa.trim() === "هانیبال";
      const candidates = [
        role.nameFa,
        isHannibalCharacter ? "hannibal" : role.id,
        ...(isHannibalCharacter ? [] : ROLE_IMAGE_ALIASES[role.id] ?? []),
      ].map(normalizeImageName).filter(Boolean);
      const matched = preparedAssets.find((asset) =>
        asset.names.some((name) =>
          candidates.some((candidate) =>
            name === candidate ||
            name === "role" + candidate ||
            name === "card" + candidate ||
            name === "image" + candidate,
          ),
        ),
      );
      if (matched?.secure_url) mapped[key] = matched.secure_url;
    }
  }

  return mapped;
}

function applyCloudinaryRoleImages(config: AppContentConfig, assets: CloudinaryAsset[]): AppContentConfig {
  const roleImages = { ...config.roleImages };
  const automaticImages = matchCloudinaryRoleImages(
    config.scenarios,
    assets,
    config.disabledRoleImages ?? [],
  );

  for (const [key, url] of Object.entries(automaticImages)) {
    const currentUrl = roleImages[key];
    if (!currentUrl || currentUrl.includes(".public.blob.vercel-storage.com")) {
      roleImages[key] = url;
    }
  }

  return { ...config, roleImages };
}

async function readAppConfigImpl(): Promise<AppContentConfig> {
  const fallback = defaultAppConfig();
  if (!getCloudinaryCredentials()) return fallback;

  try {
    const storedConfig = (await readCloudinaryRawConfig()) ?? fallback;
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
          (role) =>
            (role.id === "simple-mafia" || role.id === "sniper") &&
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
    const newConcertImageKey = "concert";
    const roleImageNeedsMigration = Object.prototype.hasOwnProperty.call(migratedRoleImages, oldConcertImageKey);
    if (roleImageNeedsMigration) {
      if (!migratedRoleImages[newConcertImageKey]) {
        migratedRoleImages[newConcertImageKey] = migratedRoleImages[oldConcertImageKey]!;
      }
      delete migratedRoleImages[oldConcertImageKey];
    }

    let normalizedConfig: AppContentConfig = {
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

    if (additions.length > 0 || catalogueNeedsMigration || roleImageNeedsMigration) {
      try {
        await uploadCloudinaryRawConfig(normalizedConfig);
      } catch (error) {
        console.error("Cloudinary catalogue migration could not be saved:", error);
      }
    }

    const assets = await listCloudinaryRoleAssets();
    normalizedConfig = applyCloudinaryRoleImages(normalizedConfig, assets);
    return rememberAppConfig(normalizedConfig);
  } catch (error) {
    console.error("Cloudinary app configuration could not be loaded:", error);
    const assets = await listCloudinaryRoleAssets();
    return rememberAppConfig(applyCloudinaryRoleImages(fallback, assets));
  }
}

export const readAppConfig = cache(readAppConfigImpl);

export async function writeAppConfig(input: unknown): Promise<AppContentConfig> {
  const config = validateAppConfig(input);
  await uploadCloudinaryRawConfig(config);
  return rememberAppConfig(config);
}

export async function uploadCloudinaryImage(file: File, key: string, category: string): Promise<string> {
  const credentials = getCloudinaryCredentials();
  if (!credentials) {
    throw new Error("Cloudinary متصل نیست. متغیرهای CLOUDINARY را در Vercel بررسی کنید.");
  }

  const digest = createHash("sha256").update(key).digest("hex").slice(0, 24);
  const form = new FormData();
  form.set("file", file, file.name);
  form.set("public_id", "admin/" + category + "-" + digest);
  form.set("asset_folder", CLOUDINARY_ASSET_FOLDER);
  form.set("overwrite", "true");
  form.set("unique_filename", "false");
  form.set("invalidate", "true");

  const response = await fetch(cloudinaryApiUrl(credentials, "image/upload"), {
    method: "POST",
    headers: { Authorization: credentials.authorization },
    body: form,
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({})) as {
    secure_url?: string;
    error?: { message?: string };
  };
  if (!response.ok || !result.secure_url) {
    throw new Error(result.error?.message || "Cloudinary image upload failed (" + response.status + ").");
  }
  cloudinaryAssetCache = null;
  return result.secure_url;
}

/** Deliberately preserve legacy Blob assets; the old store is suspended and must not be modified. */
export async function deleteOldRoleImage(_url: string | undefined): Promise<void> {
  // Legacy Vercel Blob and previous Cloudinary files are retained as backups.
}
