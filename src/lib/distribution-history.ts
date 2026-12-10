import type { AppContentConfig, Team } from "@/lib/scenarios";
import { getScenarioDeckOptions } from "@/lib/scenarios";
import type {
  DistributionHistoryRecord,
  DistributionHistorySubmission,
} from "@/lib/distribution-history-types";

const HISTORY_FOLDER = "rb-game-history";
const HISTORY_PAGE_SIZE = 30;

type CloudinaryCredentials = {
  cloudName: string;
  authorization: string;
};

function getCloudinaryCredentials(): CloudinaryCredentials {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary برای ذخیره تاریخچه بازی‌ها تنظیم نشده است.");
  }
  return {
    cloudName,
    authorization: "Basic " + Buffer.from(apiKey + ":" + apiSecret).toString("base64"),
  };
}

function cloudinaryApiUrl(credentials: CloudinaryCredentials, path: string): string {
  return "https://api.cloudinary.com/v1_1/" + credentials.cloudName + "/" + path.replace(/^\\/+/, "");
}

function sameDeck(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const counts = (items: string[]) => {
    const result = new Map<string, number>();
    for (const item of items) result.set(item, (result.get(item) ?? 0) + 1);
    return result;
  };
  const expected = counts(left);
  const actual = counts(right);
  return expected.size === actual.size &&
    [...expected.entries()].every(([roleId, count]) => actual.get(roleId) === count);
}

export function validateDistributionHistorySubmission(
  input: unknown,
  config: AppContentConfig,
): DistributionHistoryRecord {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("اطلاعات بازی معتبر نیست.");
  }
  const source = input as Partial<DistributionHistorySubmission>;
  if (typeof source.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(source.id)) {
    throw new Error("شناسه بازی معتبر نیست.");
  }
  if (typeof source.scenarioId !== "string" || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(source.scenarioId)) {
    throw new Error("سناریوی بازی معتبر نیست.");
  }
  if (source.scenarioId === "target") {
    throw new Error("مرحله تارگت به‌تنهایی یک توزیع کامل نیست.");
  }
  if (source.distributionMode !== "sequential" && source.distributionMode !== "player-choice") {
    throw new Error("روش پخش نقش‌ها معتبر نیست.");
  }
  if (!Array.isArray(source.assignments) || source.assignments.length < 10 || source.assignments.length > 20) {
    throw new Error("تعداد بازیکنان در سابقه بازی معتبر نیست.");
  }

  const scenario = config.scenarios.find((item) => item.id === source.scenarioId);
  if (!scenario) throw new Error("سناریوی ثبت‌شده دیگر در مجموعه وجود ندارد.");

  const rolesById = new Map(scenario.roles.map((role) => [role.id, role]));
  const rawAssignments = source.assignments;
  const assignments = rawAssignments.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("اطلاعات یکی از بازیکنان معتبر نیست.");
    }
    const playerNumber = entry.playerNumber;
    if (!Number.isInteger(playerNumber) || playerNumber !== index + 1) {
      throw new Error("ترتیب بازیکنان در سابقه بازی معتبر نیست.");
    }
    if (typeof entry.roleId !== "string" || !rolesById.has(entry.roleId)) {
      throw new Error("یکی از نقش‌های ثبت‌شده متعلق به این سناریو نیست.");
    }
    if (typeof entry.playerName !== "string" || entry.playerName.length > 60) {
      throw new Error("نام یکی از بازیکنان معتبر نیست.");
    }
    const playerName = entry.playerName.replace(/[\\u0000-\\u001F\\u007F]/g, "").trim();
    if (!playerName) throw new Error("نام بازیکن نمی‌تواند خالی باشد.");
    const role = rolesById.get(entry.roleId)!;
    return {
      playerNumber,
      playerName,
      roleId: role.id,
      roleNameFa: role.nameFa,
      team: role.team as Team,
    };
  });

  const submittedDeck = assignments.map((item) => item.roleId);
  const validDeck = getScenarioDeckOptions(scenario).some((option) =>
    sameDeck(option.deck, submittedDeck),
  );
  if (!validDeck) {
    throw new Error("ترکیب نقش‌های ثبت‌شده با دسته معتبر این سناریو مطابقت ندارد.");
  }

  return {
    id: source.id.toLowerCase(),
    scenarioId: scenario.id,
    scenarioNameFa: scenario.nameFa,
    scenarioNameEn: scenario.nameEn,
    playerCount: assignments.length,
    distributionMode: source.distributionMode,
    completedAt: new Date().toISOString(),
    assignments,
  };
}

export async function saveDistributionHistoryRecord(
  record: DistributionHistoryRecord,
): Promise<void> {
  const credentials = getCloudinaryCredentials();
  const form = new FormData();
  form.set(
    "file",
    new Blob([JSON.stringify(record)], { type: "application/json" }),
    record.id + ".json",
  );
  form.set("public_id", HISTORY_FOLDER + "/" + record.id + ".json");
  form.set("asset_folder", HISTORY_FOLDER);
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
    throw new Error(result.error?.message || "ذخیره سابقه بازی در فضای ابری انجام نشد.");
  }
}

export async function listDistributionHistoryRecords(cursor?: string): Promise<{
  records: DistributionHistoryRecord[];
  nextCursor: string | null;
}> {
  const credentials = getCloudinaryCredentials();
  const params = new URLSearchParams({
    prefix: HISTORY_FOLDER + "/",
    max_results: String(HISTORY_PAGE_SIZE),
    direction: "desc",
  });
  if (cursor) params.set("next_cursor", cursor);

  const response = await fetch(
    cloudinaryApiUrl(credentials, "resources/raw/upload?" + params.toString()),
    { headers: { Authorization: credentials.authorization }, cache: "no-store" },
  );
  const result = await response.json().catch(() => ({})) as {
    resources?: Array<{ public_id?: string; secure_url?: string }>;
    next_cursor?: string | null;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(result.error?.message || "دریافت تاریخچه بازی‌ها انجام نشد.");
  }

  const resources = (result.resources ?? []).filter(
    (asset): asset is { public_id: string; secure_url: string } =>
      typeof asset.public_id === "string" &&
      asset.public_id.startsWith(HISTORY_FOLDER + "/") &&
      typeof asset.secure_url === "string" &&
      asset.secure_url.startsWith("https://"),
  );

  const loaded = await Promise.all(resources.map(async (asset) => {
    try {
      const fileResponse = await fetch(asset.secure_url, { cache: "no-store" });
      if (!fileResponse.ok) return null;
      const record = await fileResponse.json() as DistributionHistoryRecord;
      if (!record || typeof record.id !== "string" || !Array.isArray(record.assignments)) return null;
      return record;
    } catch {
      return null;
    }
  }));

  const records = loaded
    .filter((record): record is DistributionHistoryRecord => Boolean(record))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

  return {
    records,
    nextCursor: result.next_cursor ?? null,
  };
}
