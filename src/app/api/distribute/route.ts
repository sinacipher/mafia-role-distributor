import { NextResponse } from "next/server";
import { readAppConfig } from "@/lib/admin-config";
import { createAssignments } from "@/lib/distribution";
import { getScenarioDeckOptions, type TargetHandoff } from "@/lib/scenarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DistributionRequest = {
  scenarioId?: unknown;
  playerCount?: unknown;
  handoff?: unknown;
  previousRoleOrder?: unknown;
};

function isTargetHandoff(value: unknown, scenarioId: string): value is TargetHandoff {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<TargetHandoff>;
  return item.scenarioId === scenarioId &&
    item.reservedRoleId === "godfather" &&
    Number.isInteger(item.reservedPlayerIndex) &&
    (item.reservedPlayerIndex ?? -1) >= 0 &&
    (item.reservedPlayerIndex ?? 10) <= 9;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return NextResponse.json({ error: "درخواست از مبدأ مجاز نیست." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
    }
  }

  let input: DistributionRequest;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 5_000) {
      return NextResponse.json({ error: "درخواست توزیع بیش از حد مجاز است." }, { status: 413 });
    }
    input = JSON.parse(rawBody) as DistributionRequest;
  } catch {
    return NextResponse.json({ error: "اطلاعات درخواست معتبر نیست." }, { status: 400 });
  }

  if (
    typeof input.scenarioId !== "string" ||
    input.scenarioId.length < 1 ||
    input.scenarioId.length > 80 ||
    typeof input.playerCount !== "number" ||
    !Number.isInteger(input.playerCount) ||
    (input.playerCount as number) < 10 ||
    (input.playerCount as number) > 20
  ) {
    return NextResponse.json({ error: "سناریو یا تعداد بازیکنان معتبر نیست." }, { status: 400 });
  }

  let previousRoleOrder: string[] | undefined;
  if (input.previousRoleOrder !== undefined) {
    if (
      !Array.isArray(input.previousRoleOrder) ||
      input.previousRoleOrder.length > 20 ||
      !input.previousRoleOrder.every((roleId) => typeof roleId === "string" && roleId.length <= 100)
    ) {
      return NextResponse.json({ error: "توزیع قبلی معتبر نیست." }, { status: 400 });
    }
    previousRoleOrder = input.previousRoleOrder;
  }

  const handoff = input.handoff === undefined || input.handoff === null
    ? null
    : isTargetHandoff(input.handoff, input.scenarioId)
      ? input.handoff
      : undefined;
  if (handoff === undefined) {
    return NextResponse.json({ error: "اطلاعات انتقال پدرخوانده معتبر نیست." }, { status: 400 });
  }

  let config: Awaited<ReturnType<typeof readAppConfig>>;
  try {
    config = await readAppConfig();
  } catch {
    return NextResponse.json({ error: "تنظیمات سناریو در حال حاضر در دسترس نیست." }, { status: 503 });
  }

  const scenario = config.scenarios.find((item) => item.id === input.scenarioId);
  if (!scenario || scenario.enabled === false) {
    return NextResponse.json({ error: "این سناریو فعال یا موجود نیست." }, { status: 404 });
  }

  const deckOption = getScenarioDeckOptions(scenario).find(
    (option) => option.playerCount === input.playerCount,
  );
  if (!deckOption) {
    return NextResponse.json({ error: "این تعداد بازیکن برای سناریوی انتخاب‌شده پشتیبانی نمی‌شود." }, { status: 400 });
  }

  try {
    const selectedScenario = { ...scenario, deck: [...deckOption.deck] };
    const players = Array.from({ length: deckOption.playerCount }, (_, index) => ({
      id: `player-${index + 1}`,
      name: "بازیکن",
    }));
    const assignments = createAssignments(
      selectedScenario,
      players,
      handoff,
      globalThis.crypto,
      previousRoleOrder,
    );

    return NextResponse.json({
      roleIds: assignments.map((assignment) => assignment.role.id),
      dealId: globalThis.crypto.randomUUID(),
      source: "server",
    }, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "توزیع نقش انجام نشد.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
