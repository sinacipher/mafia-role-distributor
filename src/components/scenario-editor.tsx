"use client";

import { useMemo, useState } from "react";
import { Download, FileJson, Plus, Save, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { validateVersion } from "@/lib/distribution";
import { cloneInitialScenarios, isTeam, TEAM_LABELS, type RoleDefinition, type ScenarioConfig, type ScenarioVersion, type Team } from "@/lib/scenarios";

interface ScenarioEditorProps {
  initialScenarios: ScenarioConfig[];
  onSave: (scenarios: ScenarioConfig[]) => void;
  onClose: () => void;
}

const teamOptions: Team[] = ["mafia", "citizen", "independent", "other"];

function invalidateRoleVerification(scenario: ScenarioConfig, roles: RoleDefinition[]): ScenarioConfig {
  const versions = Object.fromEntries(Object.entries(scenario.versions).map(([key, version]) => {
    const { verification: _oldVerification, ...rest } = version;
    return [key, { ...rest, verified: false }];
  }));
  return { ...scenario, roles, versions };
}

function safeHttpUrl(candidate: string, fallback: string): string {
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : fallback;
  } catch {
    return fallback;
  }
}

function checkCatalogueShape(value: unknown): value is ScenarioConfig[] {
  if (!Array.isArray(value)) return false;
  const base = cloneInitialScenarios();
  if (value.length !== base.length) return false;
  const incomingIds = value.map((item: any) => item?.id);
  if (new Set(incomingIds).size !== base.length) return false;

  return base.every((expected, index) => {
    const incoming: any = value[index];
    if (!incoming || incoming.id !== expected.id || !Array.isArray(incoming.supportedPlayers)) return false;
    if (typeof incoming.sourceUrl !== "string" || !Array.isArray(incoming.roles) || !incoming.versions || typeof incoming.versions !== "object") return false;
    if (!incoming.roles.every((role: any) => role && typeof role.id === "string" && typeof role.nameFa === "string" && isTeam(role.team))) return false;
    if (new Set(incoming.supportedPlayers).size !== incoming.supportedPlayers.length) return false;
    if (!incoming.supportedPlayers.every((count: unknown) => Number.isInteger(count) && Number(count) >= 2 && Number(count) <= 100)) return false;

    const versionKeys = Object.keys(incoming.versions);
    if (versionKeys.length !== incoming.supportedPlayers.length) return false;
    if (!versionKeys.every((key) => incoming.supportedPlayers.includes(Number(key)))) return false;

    return incoming.supportedPlayers.every((count: number) => {
      const version = incoming.versions[String(count)];
      return version
        && version.playerCount === count
        && Array.isArray(version.deck)
        && version.deck.every((id: unknown) => typeof id === "string")
        && typeof version.verified === "boolean";
    });
  });
}

export default function ScenarioEditor({ initialScenarios, onSave, onClose }: ScenarioEditorProps) {
  const [scenarios, setScenarios] = useState<ScenarioConfig[]>(() => structuredClone(initialScenarios));
  const [selectedId, setSelectedId] = useState(initialScenarios[0]?.id ?? "");
  const selectedScenario = scenarios.find((item) => item.id === selectedId) ?? scenarios[0];
  const [selectedCount, setSelectedCount] = useState(selectedScenario?.supportedPlayers[0] ?? 10);
  const [newPlayerCount, setNewPlayerCount] = useState("10");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [newRoleTeam, setNewRoleTeam] = useState<Team>("citizen");
  const [deckText, setDeckText] = useState(() => {
    const version = selectedScenario?.versions[String(selectedScenario.supportedPlayers[0])];
    return version?.deck.join("\n") ?? "";
  });
  const [verified, setVerified] = useState(false);
  const [checkedBy, setCheckedBy] = useState("");
  const [sourceUrl, setSourceUrl] = useState(selectedScenario?.sourceUrl ?? "");
  const [verificationNotes, setVerificationNotes] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const previewDeck = useMemo(() => deckText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean), [deckText]);
  const roleNameById = useMemo(() => {
    const entries: Array<[string, string]> = (selectedScenario?.roles ?? []).map((role) => [role.id, role.nameFa]);
    return new Map(entries);
  }, [selectedScenario]);

  function reloadEditorState(scenario: ScenarioConfig, count: number) {
    const version = scenario.versions[String(count)];
    setDeckText(version?.deck.join("\n") ?? "");
    setVerified(Boolean(version?.verified));
    setCheckedBy(version?.verification?.checkedBy ?? "");
    setSourceUrl(version?.verification?.sourceUrl ?? scenario.sourceUrl);
    setVerificationNotes(version?.verification?.notes ?? "");
    setErrors([]);
    setMessage("");
  }

  function chooseScenario(id: string) {
    const scenario = scenarios.find((item) => item.id === id);
    if (!scenario) return;
    setSelectedId(id);
    const count = scenario.supportedPlayers[0] ?? 10;
    setSelectedCount(count);
    setNewPlayerCount(String(count));
    reloadEditorState(scenario, count);
  }

  function chooseCount(count: number) {
    if (!selectedScenario) return;
    setSelectedCount(count);
    setNewPlayerCount(String(count));
    reloadEditorState(selectedScenario, count);
  }

  function addVersion() {
    if (!selectedScenario) return;
    const count = Number.parseInt(newPlayerCount, 10);
    if (!Number.isInteger(count) || count < 2 || count > 100) {
      setMessage("تعداد بازیکنان باید عددی بین ۲ تا ۱۰۰ باشد.");
      return;
    }
    if (selectedScenario.supportedPlayers.includes(count)) {
      chooseCount(count);
      setMessage("این نسخه از قبل وجود دارد.");
      return;
    }
    mutateSelected((scenario) => ({
      ...scenario,
      supportedPlayers: [...scenario.supportedPlayers, count].sort((a, b) => a - b),
      versions: { ...scenario.versions, [String(count)]: { playerCount: count, deck: [], verified: false } },
    }));
    setSelectedCount(count);
    setDeckText("");
    setVerified(false);
    setCheckedBy("");
    setSourceUrl(selectedScenario.sourceUrl);
    setVerificationNotes("");
    setErrors([]);
    setMessage(`نسخهٔ ${count} نفره ایجاد شد؛ تعداد کارت‌ها و نقش‌ها باید تکمیل شود.`);
  }

  function mutateSelected(update: (scenario: ScenarioConfig) => ScenarioConfig) {
    setScenarios((current) => current.map((scenario) => scenario.id === selectedId ? update(scenario) : scenario));
  }

  function addRole() {
    if (!selectedScenario) return;
    const roleId = newRoleId.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
    if (!newRoleName.trim() || !roleId) {
      setMessage("نام فارسی و شناسه انگلیسی نقش را وارد کنید.");
      return;
    }
    if (selectedScenario.roles.some((role) => role.id === roleId)) {
      setMessage("این شناسه قبلاً تعریف شده است.");
      return;
    }
    const role: RoleDefinition = { id: roleId, nameFa: newRoleName.trim(), team: newRoleTeam };
    mutateSelected((scenario) => invalidateRoleVerification(scenario, [...scenario.roles, role]));
    setVerified(false);
    setNewRoleName("");
    setNewRoleId("");
    setMessage("نقش به فهرست همین سناریو اضافه شد. هنوز در دسته کارت‌های نسخه قرار نگرفته است.");
  }

  function updateRole(roleId: string, patch: Partial<RoleDefinition>) {
    mutateSelected((scenario) => invalidateRoleVerification(
      scenario,
      scenario.roles.map((role) => role.id === roleId ? { ...role, ...patch } : role),
    ));
    setVerified(false);
  }

  function deleteRole(roleId: string) {
    if (!selectedScenario) return;
    const referenced = Object.values(selectedScenario.versions).some((version) => version.deck.includes(roleId));
    const role = selectedScenario.roles.find((item) => item.id === roleId);
    const requiredAsFiller = role?.nameFa === "شهروند ساده"
      && selectedScenario.supportedPlayers.some((count) => (selectedScenario.versions[String(count)]?.deck.length ?? 0) < count);
    if (referenced || requiredAsFiller) {
      setMessage(requiredAsFiller
        ? "شهروند ساده برای تکمیل نسخه‌هایی که استخر کوتاه‌تری دارند لازم است و قابل حذف نیست."
        : "این نقش در یکی از استخرهای سناریو استفاده شده است. ابتدا آن را از تمام استخرها حذف کنید.");
      return;
    }
    mutateSelected((scenario) => invalidateRoleVerification(
      scenario,
      scenario.roles.filter((role) => role.id !== roleId),
    ));
    setVerified(false);
  }

  function saveVersion() {
    if (!selectedScenario) return;
    const deck = previewDeck;
    const nextVersion: ScenarioVersion = {
      playerCount: selectedCount,
      deck,
      verified,
      ...(verified ? {
        verification: {
          checkedBy: checkedBy.trim(),
          sourceUrl: sourceUrl.trim(),
          notes: verificationNotes.trim(),
          checkedAt: new Date().toISOString(),
        },
      } : {}),
    };
    const validation = validateVersion(selectedScenario, nextVersion);
    if (verified && !validation.valid) {
      setErrors(validation.errors);
      setMessage("تأیید انجام نشد؛ خطاهای اعتبارسنجی را برطرف کنید.");
      return;
    }
    if (verified && (!checkedBy.trim() || !sourceUrl.trim() || !verificationNotes.trim())) {
      setErrors(["نام بررسی‌کننده، لینک منبع و یادداشت بررسی لازم است."]);
      return;
    }
    mutateSelected((scenario) => ({
      ...scenario,
      supportedPlayers: scenario.supportedPlayers.includes(selectedCount) ? scenario.supportedPlayers : [...scenario.supportedPlayers, selectedCount].sort((a, b) => a - b),
      versions: { ...scenario.versions, [String(selectedCount)]: nextVersion },
    }));
    setErrors([]);
    setMessage(verified
      ? "استخر نقش این نسخه فعال و از نظر ساختاری معتبر شد."
      : "استخر نقش ذخیره شد؛ برای فعال شدن، گزینهٔ فعال‌سازی نسخه را روشن کنید.");
  }

  function saveAll() {
    const catalogueProblems: string[] = [];
    for (const scenario of scenarios) {
      for (const count of scenario.supportedPlayers) {
        const version = scenario.versions[String(count)];
        if (!version) catalogueProblems.push(`${scenario.nameFa} · ${count}: نسخه وجود ندارد`);
        else if (version.verified) {
          const validation = validateVersion(scenario, version);
          if (!validation.valid) catalogueProblems.push(`${scenario.nameFa} · ${count}: ${validation.errors.join("، ")}`);
        }
      }
    }
    if (catalogueProblems.length) {
      setErrors(catalogueProblems.slice(0, 8));
      setMessage("برخی استخرهای فعال نامعتبر هستند.");
      return;
    }
    onSave(scenarios);
    setMessage("همهٔ تغییرات در همین مرورگر ذخیره شدند.");
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(scenarios, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mafia-legendary-scenarios.config.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importJson(file?: File) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!checkCatalogueShape(parsed)) throw new Error(`فایل باید شامل دقیقاً ${cloneInitialScenarios().length} سناریوی فعلی و ساختار نسخه‌های معتبر باشد.`);
      setScenarios(parsed);
      setMessage("فایل پیکربندی بارگذاری شد. برای ذخیرهٔ دائمی روی «ذخیره همه تغییرات» بزنید.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "فایل JSON قابل خواندن نیست.");
    }
  }

  if (!selectedScenario) return null;
  const validationForPreview = validateVersion(selectedScenario, {
    playerCount: selectedCount,
    deck: previewDeck,
    verified,
    ...(verified ? { verification: { checkedBy, sourceUrl, notes: verificationNotes, checkedAt: "preview" } } : {}),
  });

  return (
    <div className="shell page-wrap">
      <button className="back-link" onClick={onClose}><X size={15} /> بستن و بازگشت</button>
      <div className="eyebrow"><FileJson size={14} /> مدیریت داده‌های سناریو</div>
      <h1 className="page-title">تکمیل بانک نقش‌ها</h1>
      <p className="page-description">نقش‌های هر سناریو در یک استخر قابل انتخاب نگهداری می‌شوند. موتور توزیع به تعداد نفرات از این استخر انتخاب می‌کند و کمبود را با شهروند ساده پر می‌کند.</p>
      <div className="notice warning"><ShieldCheck size={18} /><div><strong>قاعدهٔ استخر نقش</strong>فهرست نقش‌ها از استخراج ارسالی شما آمده است. اگر نقش‌های استخر از تعداد بازیکنان بیشتر باشند، موتور به‌صورت تصادفی به همان تعداد نقش انتخاب می‌کند؛ اگر کمتر باشند، جای خالی را با «شهروند ساده» پر می‌کند. تکرار یک شناسه در استخر، احتمال انتخاب آن نقش را بیشتر می‌کند.</div></div>

      <div className="editor-layout">
        <aside className="panel editor-sidebar">
          {scenarios.map((scenario) => {
            const ready = scenario.supportedPlayers.filter((count) => {
              const version = scenario.versions[String(count)];
              return version && version.verified && validateVersion(scenario, version).valid;
            }).length;
            return (
              <button key={scenario.id} className={`editor-scenario ${scenario.id === selectedId ? "active" : ""}`} onClick={() => chooseScenario(scenario.id)}>
                <span>{scenario.nameFa}</span><small>{scenario.supportedPlayers.length ? `${ready}/${scenario.supportedPlayers.length}` : "بدون نسخه"}</small>
              </button>
            );
          })}
        </aside>

        <main className="panel editor-main">
          <div className="section-head">
            <div><h2>{selectedScenario.nameFa}</h2><p>{selectedScenario.nameEn} · پیکربندی مستقل برای هر تعداد بازیکن</p></div>
            <a href={safeHttpUrl(selectedScenario.sourceUrl, "https://mafialegendary.com/scenarios")} target="_blank" rel="noreferrer" className="quiet-btn">مشاهده منبع ↗</a>
          </div>

          <div style={{ marginBottom: 25 }}>
            <label className="field-label">نسخهٔ بازیکنان</label>
            <div className="version-grid" style={{ marginTop: 0 }}>
              {selectedScenario.supportedPlayers.map((count) => {
                const version = selectedScenario.versions[String(count)];
                const isReady = Boolean(version?.verified && validateVersion(selectedScenario, version).valid);
                return (
                  <button key={count} className={`version-choice ${selectedCount === count ? "selected" : ""}`} onClick={() => chooseCount(count)}>
                    <strong>{count}</strong><span>{isReady ? "فعال" : "نیازمند اصلاح"}</span>
                  </button>
                );
              })}
              <div className="editor-role-row" style={{ marginTop: 10, gridTemplateColumns: "minmax(90px, 150px) auto", maxWidth: 360 }}>
                <input className="field" type="number" min={2} max={100} value={newPlayerCount} onChange={(event) => setNewPlayerCount(event.target.value)} aria-label="تعداد بازیکنان نسخه جدید" />
                <button className="secondary-btn" onClick={addVersion}><Plus size={15} /> افزودن نسخه</button>
              </div>
              {selectedScenario.supportedPlayers.length === 0 && <p className="page-description" style={{ marginTop: 8 }}>تعداد بازیکنان برای این سناریو هنوز از منبع تأیید نشده است. برای ساخت ترکیب، تعداد نسخه را دستی اضافه کنید.</p>}
            </div>
          </div>

          <div className="section-head"><div><h2 style={{ fontSize: 15 }}>۱. نقش‌های سناریو</h2><p>نام فارسی، ترجمه و تیم نقش را مدیریت کنید.</p></div></div>
          {selectedScenario.roles.map((role) => (
            <div key={role.id} className="editor-role-row" style={{ gridTemplateColumns: "1fr 1fr 1fr auto" }}>
              <input className="field" value={role.nameFa} aria-label="نام فارسی نقش" onChange={(event) => updateRole(role.id, { nameFa: event.target.value })} />
              <input className="field" value={role.description ?? ""} aria-label="توضیح نقش" placeholder="توضیح اختیاری نقش" onChange={(event) => updateRole(role.id, { description: event.target.value })} />
              <select className="field-select" value={role.team} aria-label="تیم نقش" onChange={(event) => isTeam(event.target.value) && updateRole(role.id, { team: event.target.value })}>
                {teamOptions.map((team) => <option key={team} value={team}>{TEAM_LABELS[team]}</option>)}
              </select>
              <button className="danger-btn" onClick={() => deleteRole(role.id)} title="حذف نقش"><Trash2 size={15} /></button>
            </div>
          ))}
          <div className="editor-role-row" style={{ marginTop: 13, gridTemplateColumns: "1fr 1fr auto" }}>
            <input className="field" placeholder="نام فارسی نقش" value={newRoleName} onChange={(event) => setNewRoleName(event.target.value)} />
            <div style={{ display: "flex", gap: 7 }}>
              <input className="field" placeholder="role-id" value={newRoleId} onChange={(event) => setNewRoleId(event.target.value)} dir="ltr" />
              <select className="field-select" value={newRoleTeam} onChange={(event) => setNewRoleTeam(event.target.value as Team)}>
                {teamOptions.map((team) => <option key={team} value={team}>{TEAM_LABELS[team]}</option>)}
              </select>
            </div>
            <button className="secondary-btn" onClick={addRole}><Plus size={15} /> افزودن</button>
          </div>

          <div className="section-head" style={{ marginTop: 30 }}><div><h2 style={{ fontSize: 15 }}>۲. استخر نقش‌های قابل انتخاب</h2><p>در هر خط یک role-id وارد کنید. تکرار شناسه، وزن انتخاب آن نقش را بیشتر می‌کند.</p></div></div>
          <textarea className="field-textarea editor-deck" value={deckText} onChange={(event) => { setDeckText(event.target.value); setVerified(false); }} placeholder={selectedScenario.roles.map((role) => role.id).join("\n")} spellCheck={false} />
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, marginTop: 10, color: "var(--muted)", fontSize: 10 }}>
            <span>نقش‌های استخر: <b style={{ color: previewDeck.length ? "#9fc8b9" : "#dfad84" }}>{previewDeck.length}</b> · ظرفیت بازی: {selectedCount} نفر</span>
            <span>{previewDeck.map((id) => roleNameById.get(id) ?? `؟ ${id}`).slice(0, 5).join("، ")}{previewDeck.length > 5 ? " …" : ""}</span>
          </div>

          <div className="section-head" style={{ marginTop: 30 }}><div><h2 style={{ fontSize: 15 }}>۳. فعال‌سازی نسخه</h2><p>پس از اطمینان از نام نقش‌ها و قانون تکمیل شهروند ساده، نسخه را فعال کنید.</p></div></div>
          <label style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0", color: "#e5d3b9", fontSize: 12 }}>
            <input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} /> این استخر نقش برای توزیع فعال باشد.
          </label>
          {verified && (
            <div className="form-grid">
              <div><label className="field-label">ثبت‌کننده</label><input className="field" value={checkedBy} onChange={(event) => setCheckedBy(event.target.value)} placeholder="نام یا شناسه" /></div>
              <div><label className="field-label">لینک منبع سناریو</label><input className="field" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://..." dir="ltr" /></div>
              <div style={{ gridColumn: "1 / -1" }}><label className="field-label">یادداشت بررسی</label><textarea className="field-textarea" style={{ minHeight: 82 }} value={verificationNotes} onChange={(event) => setVerificationNotes(event.target.value)} placeholder="منبع نقش‌ها، قانون انتخاب تصادفی از استخر و تکمیل شهروند ساده را توضیح دهید." /></div>
            </div>
          )}

          <div className="notice" style={{ marginTop: 18 }}><ShieldCheck size={17} /><div><strong>نتیجهٔ اعتبارسنجی ساختاری</strong>{validationForPreview.valid ? "استخر نقش معتبر است؛ ظرفیت بازی هنگام توزیع دقیقاً تکمیل می‌شود." : validationForPreview.errors.slice(0, 2).join(" ")}</div></div>
          {errors.length > 0 && <ul className="error-list">{errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>}
          {message && <p style={{ color: "#c9b28e", fontSize: 11, lineHeight: 1.8 }}>{message}</p>}
          <div className="editor-actions">
            <button className="primary-btn" onClick={saveVersion}><Save size={15} /> ذخیره نسخه</button>
            <button className="secondary-btn" onClick={saveAll}><ShieldCheck size={15} /> ذخیره همه تغییرات</button>
            <button className="secondary-btn" onClick={exportJson}><Download size={15} /> خروجی JSON</button>
            <label className="secondary-btn" style={{ cursor: "pointer" }}><Upload size={15} /> ورود JSON<input type="file" accept="application/json,.json" hidden onChange={(event) => importJson(event.target.files?.[0])} /></label>
          </div>
        </main>
      </div>
    </div>
  );
}
