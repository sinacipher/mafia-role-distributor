"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, Check, ChevronDown, ChevronUp, CirclePlus, ClipboardList, ImagePlus, LayoutDashboard,
  LogOut, RefreshCw, Save, Shield, Sparkles, Swords, Trash2, UploadCloud, Users, X,
} from "lucide-react";
import { getRoleImageKey, SCENARIOS, type AppContentConfig, type GameExperienceConfig, type RoleDefinition, type ScenarioConfig } from "@/lib/scenarios";
import type { DistributionHistoryRecord } from "@/lib/distribution-history-types";

type Tab = "overview" | "scenarios" | "images" | "branding" | "experience" | "history";

type BrandingImageKey = "hiddenRoleBackgroundImage" | "siteBannerImage" | "siteBackgroundImage";

const BRANDING_LABELS: Record<BrandingImageKey, string> = {
  hiddenRoleBackgroundImage: "تصویر پشت کارت‌های مخفی",
  siteBannerImage: "بنر سربرگ سایت",
  siteBackgroundImage: "پس‌زمینه سراسری سایت",
};

type RoleChoice = {
  key: string;
  role: RoleDefinition;
  scenarioNames: string[];
};

function deckCount(deck: string[], roleId: string): number {
  return deck.filter((id) => id === roleId).length;
}

function replaceDeckCount(deck: string[], roleId: string, count: number): string[] {
  const existing = deckCount(deck, roleId);
  const next = deck.filter((id) => id !== roleId);
  return [...next, ...Array.from({ length: Math.max(0, count) }, () => roleId)];
}

function initialConfig(): AppContentConfig {
  return {
    scenarios: SCENARIOS,
    roleImages: {},
    scenarioImages: {},
    experience: { theme: "obsidian", phase4ScenarioIds: SCENARIOS.map((scenario) => scenario.id) },
  };
}

function formatHistoryDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function AdminPanel() {
  const [config, setConfig] = useState<AppContentConfig>(initialConfig);
  const [tab, setTab] = useState<Tab>("overview");
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [selectedScenarioId, setSelectedScenarioId] = useState("negotiator");
  const [selectedRoleKey, setSelectedRoleKey] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleTeam, setNewRoleTeam] = useState<"mafia" | "citizen" | "independent">("citizen");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [historyRecords, setHistoryRecords] = useState<DistributionHistoryRecord[]>([]);
  const [historyNextCursor, setHistoryNextCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  async function loadAdminConfig(): Promise<boolean> {
    setChecking(true);
    try {
      const response = await fetch("/api/admin/config", { cache: "no-store" });
      if (response.status === 401) {
        setAuthenticated(false);
        return false;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "دریافت اطلاعات مدیریت انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setAuthenticated(true);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "اتصال به پنل مدیریت برقرار نشد.");
      setAuthenticated(false);
      return false;
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void loadAdminConfig();
  }, []);

  async function loadHistory(append = false) {
    if (historyLoading) return;
    const cursor = append ? historyNextCursor : null;
    if (append && !cursor) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const url = cursor
        ? `/api/distribution-history?cursor=${encodeURIComponent(cursor)}`
        : "/api/distribution-history";
      const response = await fetch(url, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) setAuthenticated(false);
        throw new Error(result.error || "دریافت تاریخچه بازی‌ها انجام نشد.");
      }
      const records = Array.isArray(result.records)
        ? result.records as DistributionHistoryRecord[]
        : [];
      setHistoryRecords((current) => {
        const combined = append ? [...current, ...records] : records;
        return Array.from(new Map(combined.map((record) => [record.id, record])).values());
      });
      setHistoryNextCursor(typeof result.nextCursor === "string" ? result.nextCursor : null);
    } catch (caught) {
      setHistoryError(caught instanceof Error ? caught.message : "دریافت تاریخچه بازی‌ها انجام نشد.");
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (authenticated && tab === "history" && historyRecords.length === 0 && !historyLoading) {
      void loadHistory(false);
    }
  }, [authenticated, tab]);

  const activeScenario = config.scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? config.scenarios[0];

  const roleChoices = useMemo<RoleChoice[]>(() => {
    const choices = new Map<string, RoleChoice>();
    for (const scenario of config.scenarios) {
      for (const role of scenario.roles) {
        const key = getRoleImageKey(role);
        const existing = choices.get(key);
        if (existing) {
          if (!existing.scenarioNames.includes(scenario.nameFa)) existing.scenarioNames.push(scenario.nameFa);
        } else {
          choices.set(key, { key, role, scenarioNames: [scenario.nameFa] });
        }
      }
    }
    return [...choices.values()].sort((a, b) => a.role.nameFa.localeCompare(b.role.nameFa, "fa"));
  }, [config.scenarios]);

  const selectedRole = roleChoices.find((choice) => choice.key === selectedRoleKey) ?? roleChoices[0];
  const uploadedImageCount = Object.keys(config.roleImages).filter((key) => Boolean(config.roleImages[key])).length;
  const activeScenarioCount = config.scenarios.filter((scenario) => scenario.enabled !== false).length;
  const deckTotal = activeScenario?.deck.length ?? 0;
  const deckValid = deckTotal >= 10 && deckTotal <= 20;

  function updateScenario(id: string, updater: (scenario: ScenarioConfig) => ScenarioConfig) {
    setConfig((current) => ({
      ...current,
      scenarios: current.scenarios.map((scenario) => scenario.id === id ? updater(scenario) : scenario),
    }));
  }

  function updateRole(roleId: string, patch: Partial<RoleDefinition>) {
    if (!activeScenario) return;
    updateScenario(activeScenario.id, (scenario) => ({
      ...scenario,
      roles: scenario.roles.map((role) => role.id === roleId ? { ...role, ...patch } : role),
    }));
  }

  function updateDeckCount(roleId: string, count: number) {
    if (!activeScenario) return;
    const safeCount = Math.max(0, Math.min(20, Math.floor(count || 0)));
    updateScenario(activeScenario.id, (scenario) => ({
      ...scenario,
      deck: replaceDeckCount(scenario.deck, roleId, safeCount),
    }));
  }

  function addRole() {
    if (!activeScenario || !newRoleName.trim()) return;
    const id = `custom-${Date.now().toString(36)}`;
    updateScenario(activeScenario.id, (scenario) => ({
      ...scenario,
      roles: [...scenario.roles, { id, nameFa: newRoleName.trim(), team: newRoleTeam }],
      deck: scenario.deck.length < 20 ? [...scenario.deck, id] : scenario.deck,
    }));
    setNewRoleName("");
    setNotice("نقش جدید به سناریو اضافه شد.");
  }

  function removeRole(roleId: string) {
    if (!activeScenario) return;
    updateScenario(activeScenario.id, (scenario) => ({
      ...scenario,
      roles: scenario.roles.filter((role) => role.id !== roleId),
      deck: scenario.deck.filter((id) => id !== roleId),
    }));
  }

  function addScenario() {
    const id = `custom-${Date.now().toString(36)}`;
    const roles: RoleDefinition[] = [
      { id: "mafia-one", nameFa: "مافیا ۱", team: "mafia" },
      { id: "mafia-two", nameFa: "مافیا ۲", team: "mafia" },
      { id: "mafia-three", nameFa: "مافیا ۳", team: "mafia" },
      ...Array.from({ length: 7 }, (_, index) => ({
        id: `citizen-${index + 1}`,
        nameFa: index === 6 ? "شهروند ساده" : `شهروند ${index + 1}`,
        team: "citizen" as const,
      })),
    ];
    const scenario: ScenarioConfig = {
      id,
      nameFa: "سناریوی جدید",
      nameEn: "New scenario",
      description: "۳ مافیا · ۷ شهروند",
      roles,
      deck: roles.map((role) => role.id),
      enabled: true,
    };
    setConfig((current) => ({ ...current, scenarios: [...current.scenarios, scenario] }));
    setSelectedScenarioId(id);
    setTab("scenarios");
    setNotice("سناریوی جدید ساخته شد. نام و ترکیب آن را تنظیم کنید.");
  }

  function removeScenario(id: string) {
    if (id === "target") return;
    setConfig((current) => ({
      ...current,
      scenarios: current.scenarios.filter((scenario) => scenario.id !== id),
    }));
    const next = config.scenarios.find((scenario) => scenario.id !== id);
    if (next) setSelectedScenarioId(next.id);
    setNotice("سناریو حذف شد. برای ثبت نهایی، تغییرات را ذخیره کنید.");
  }

  function moveScenario(id: string, direction: -1 | 1) {
    setConfig((current) => {
      const from = current.scenarios.findIndex((scenario) => scenario.id === id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= current.scenarios.length) return current;
      const scenarios = [...current.scenarios];
      [scenarios[from], scenarios[to]] = [scenarios[to]!, scenarios[from]!];
      return { ...current, scenarios };
    });
  }

  function updateExperience(patch: Partial<GameExperienceConfig>) {
    setConfig((current) => ({
      ...current,
      experience: {
        theme: current.experience?.theme ?? "obsidian",
        phase4ScenarioIds: current.experience?.phase4ScenarioIds ?? current.scenarios.map((scenario) => scenario.id),
        ...patch,
      },
    }));
  }

  async function saveConfig() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ذخیره تنظیمات انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setNotice("تمام تغییرات با موفقیت ذخیره شد و در بازی اعمال می‌شود.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ذخیره تنظیمات انجام نشد.");
    } finally {
      setSaving(false);
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setChecking(true);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ورود انجام نشد.");
      setPassword("");
      await loadAdminConfig();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ورود انجام نشد.");
      setAuthenticated(false);
      setChecking(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setConfig(initialConfig());
    setTab("overview");
  }

  async function uploadImage(file: File) {
    if (!selectedRole) return;
    if (file.type !== "image/png" && file.type !== "image/webp" && !/\.(png|webp)$/i.test(file.name)) {
      setError("فقط تصویر PNG یا WEBP پذیرفته می‌شود.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("حجم تصویر باید حداکثر ۴ مگابایت باشد.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    const form = new FormData();
    form.set("key", selectedRole.key);
    form.set("file", file);
    try {
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "بارگذاری تصویر انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setNotice(`تصویر «${selectedRole.role.nameFa}» بارگذاری و منتشر شد.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بارگذاری تصویر انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  async function uploadBrandingImage(key: BrandingImageKey, file: File) {
    const validPng = file.type === "image/png" || /\.png$/i.test(file.name);
    const validWebp = file.type === "image/webp" || /\.webp$/i.test(file.name);
    if (!validPng && !validWebp) {
      setError("فقط تصویر PNG یا WEBP پذیرفته می‌شود.");
      return;
    }
    if (file.size < 1 || file.size > 4 * 1024 * 1024) {
      setError("حجم تصویر باید حداکثر ۴ مگابایت باشد.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    const form = new FormData();
    form.set("key", key);
    form.set("file", file);
    try {
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "بارگذاری تصویر انجام نشد.");
      setConfig(result.config as AppContentConfig);
      if (key === "siteBackgroundImage") {
        document.body.style.backgroundImage = `linear-gradient(145deg, rgba(8,8,8,.84), rgba(8,8,8,.76)), url("${result.config.siteBackgroundImage}")`;
        document.body.style.backgroundSize = "cover, cover";
        document.body.style.backgroundPosition = "center, center";
        document.body.style.backgroundRepeat = "no-repeat, no-repeat";
        document.body.style.backgroundAttachment = "fixed, fixed";
      }
      setNotice(`${BRANDING_LABELS[key]} بارگذاری و منتشر شد.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بارگذاری تصویر انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  async function uploadScenarioCardImage(scenarioId: string, file: File) {
    const validPng = file.type === "image/png" || /\.png$/i.test(file.name);
    const validWebp = file.type === "image/webp" || /\.webp$/i.test(file.name);
    if (!validPng && !validWebp) {
      setError("فقط تصویر PNG یا WEBP پذیرفته می‌شود.");
      return;
    }
    if (file.size < 1 || file.size > 4 * 1024 * 1024) {
      setError("حجم تصویر باید حداکثر ۴ مگابایت باشد.");
      return;
    }
    const scenario = config.scenarios.find((item) => item.id === scenarioId);
    if (!scenario) {
      setError("سناریوی انتخاب‌شده معتبر نیست.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    const form = new FormData();
    form.set("key", `scenarioImage:${scenarioId}`);
    form.set("file", file);
    try {
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "بارگذاری تصویر سناریو انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setNotice(`تصویر کارت «${scenario.nameFa}» بارگذاری و منتشر شد.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بارگذاری تصویر سناریو انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  async function removeScenarioCardImage(scenarioId: string) {
    const scenario = config.scenarios.find((item) => item.id === scenarioId);
    if (!scenario) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/upload?key=${encodeURIComponent(`scenarioImage:${scenarioId}`)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "حذف تصویر سناریو انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setNotice(`تصویر کارت «${scenario.nameFa}» حذف شد.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حذف تصویر سناریو انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  async function removeBrandingImage(key: BrandingImageKey) {
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/upload?key=${encodeURIComponent(key)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "حذف تصویر انجام نشد.");
      setConfig(result.config as AppContentConfig);
      if (key === "siteBackgroundImage") {
        document.body.style.backgroundImage = "";
        document.body.style.backgroundSize = "";
        document.body.style.backgroundPosition = "";
        document.body.style.backgroundRepeat = "";
        document.body.style.backgroundAttachment = "";
      }
      setNotice(`${BRANDING_LABELS[key]} حذف شد.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حذف تصویر انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  async function removeImage() {
    if (!selectedRole) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/upload?key=${encodeURIComponent(selectedRole.key)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "حذف تصویر انجام نشد.");
      setConfig(result.config as AppContentConfig);
      setNotice("تصویر نقش حذف شد.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حذف تصویر انجام نشد.");
    } finally {
      setUploading(false);
    }
  }

  if (checking) {
    return <div className="admin-loading"><span className="admin-spinner" />در حال بررسی دسترسی مدیریت…</div>;
  }

  if (!authenticated) {
    return (
      <main className="admin-login-screen">
        <motion.form className="admin-login-card" onSubmit={login} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <img className="admin-login-logo" src="/brand-full.svg" alt="روبازی کلاب" />
          <p className="admin-kicker">RB · CONTROL CENTER</p>
          <h1>ورود مدیر</h1>
          <p className="admin-muted">دسترسی به مدیریت سناریوها، نقش‌ها و تصاویر فقط برای مدیر مجاز است.</p>
          <label className="admin-field-label" htmlFor="admin-password">رمز عبور مدیریت</label>
          <input id="admin-password" className="admin-input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="admin-error">{error}</p>}
          <button className="admin-primary-button" type="submit">ورود به پنل <ArrowLeft size={17} /></button>
          <a className="admin-back-link" href="/">بازگشت به سایت</a>
        </motion.form>
      </main>
    );
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <a href="/" className="admin-brand">
          <img className="admin-brand-logo" src={config.siteBannerImage || "/brand-full.svg"} alt="روبازی کلاب" />
        </a>
        <div className="admin-sidebar-label">مدیریت مجموعه</div>
        <nav className="admin-nav" aria-label="بخش‌های مدیریت">
          <button className={tab === "overview" ? "active" : ""} onClick={() => setTab("overview")}><LayoutDashboard size={18} />نمای کلی</button>
          <button className={tab === "scenarios" ? "active" : ""} onClick={() => setTab("scenarios")}><Swords size={18} />سناریوها و نقش‌ها</button>
          <button className={tab === "images" ? "active" : ""} onClick={() => setTab("images")}><ImagePlus size={18} />کتابخانه تصاویر</button>
          <button className={tab === "branding" ? "active" : ""} onClick={() => setTab("branding")}><UploadCloud size={18} />برند و ظاهر</button>
          <button className={tab === "experience" ? "active" : ""} onClick={() => setTab("experience")}><Sparkles size={18} />تجربه بازی</button>
          <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}><ClipboardList size={18} />تاریخچه پخش نقش‌ها</button>
        </nav>
        <div className="admin-sidebar-foot">
          <span className="admin-online-dot" />ذخیره‌سازی ابری فعال
          <button onClick={logout}><LogOut size={16} />خروج از مدیریت</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <p className="admin-kicker">RUBAZI CLUB / ADMIN</p>
            <h1>{tab === "overview" ? "مرکز کنترل" : tab === "scenarios" ? "مدیریت سناریوها" : tab === "images" ? "کتابخانه تصاویر نقش‌ها" : tab === "history" ? "تاریخچه پخش نقش‌ها" : tab === "experience" ? "تجربه بازی و افکت‌ها" : "برند و ظاهر سایت"}</h1>
          </div>
          <div className="admin-header-actions">
            {tab !== "history" && <button className="admin-history-shortcut" type="button" onClick={() => setTab("history")}><ClipboardList size={15} />تاریخچه بازی‌ها</button>}
            <a className="admin-quiet-button" href="/">مشاهده سایت <ArrowLeft size={15} /></a>
            <button className="admin-save-button" onClick={saveConfig} disabled={saving}><Save size={16} />{saving ? "در حال ذخیره…" : "ذخیره همه تغییرات"}</button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {tab === "overview" && (
            <motion.section key="overview" className="admin-content" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-welcome">
                <div><span className="admin-welcome-tag">CONTROL PANEL</span><h2>همه‌چیز تحت کنترل است.</h2><p>سناریوها، ترکیب نقش‌ها و تصاویر کارت‌ها را از یک محل مدیریت کنید.</p></div>
                <div className="admin-welcome-icon"><Shield size={34} /></div>
              </div>
              <div className="admin-stat-grid">
                <div className="admin-stat"><span>سناریوهای فعال</span><strong>{activeScenarioCount}</strong><small>از {config.scenarios.length} سناریو</small></div>
                <div className="admin-stat"><span>نقش‌های تعریف‌شده</span><strong>{roleChoices.length}</strong><small>نقش‌های یکتا در کل مجموعه</small></div>
                <div className="admin-stat"><span>تصاویر بارگذاری‌شده</span><strong>{uploadedImageCount}</strong><small>از {roleChoices.length} تصویر نقش</small></div>
              </div>
              <div className="admin-section-heading"><div><h2>سناریوهای مجموعه</h2><p>وضعیت و ترکیب فعلی هر سناریو</p></div><button className="admin-outline-button" onClick={() => setTab("scenarios")}>مدیریت سناریوها <ArrowLeft size={15} /></button></div>
              <div className="admin-overview-list">
                {config.scenarios.map((scenario) => (
                  <button className="admin-overview-row" key={scenario.id} onClick={() => { setSelectedScenarioId(scenario.id); setTab("scenarios"); }}>
                    <span className="admin-row-icon"><Swords size={18} /></span>
                    <span className="admin-row-name"><strong>{scenario.nameFa}</strong><small>{scenario.nameEn}</small></span>
                    <span className="admin-row-meta">{scenario.deck.length} کارت</span>
                    <span className={scenario.enabled === false ? "admin-status off" : "admin-status"}>{scenario.enabled === false ? "غیرفعال" : "فعال"}</span>
                    <ArrowLeft size={15} className="admin-row-arrow" />
                  </button>
                ))}
              </div>
            </motion.section>
          )}

          {tab === "scenarios" && (
            <motion.section key="scenarios" className="admin-content" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-toolbar"><p>نام سناریو، نقش‌ها، تیم هر نقش و تعداد کارت‌های داخل دسته را تغییر دهید. هر دسته باید بین ۱۰ تا ۲۰ کارت داشته باشد.</p><button className="admin-primary-button compact" onClick={addScenario}><CirclePlus size={16} />سناریوی جدید</button></div>
              <div className="admin-editor-layout">
                <aside className="admin-scenario-list">
                  <div className="admin-mini-heading">فهرست سناریوها</div>
                  {config.scenarios.map((scenario, index) => (
                    <div className={activeScenario?.id === scenario.id ? "admin-scenario-select selected" : "admin-scenario-select"} key={scenario.id}>
                      <button className="admin-scenario-main" onClick={() => setSelectedScenarioId(scenario.id)}>
                        <strong>{scenario.nameFa}</strong>
                        <small>{scenario.deck.length} کارت</small>
                      </button>
                      <span className="admin-sort-controls">
                        <button aria-label="انتقال به بالا" onClick={() => moveScenario(scenario.id, -1)} disabled={index === 0}><ChevronUp size={14} /></button>
                        <button aria-label="انتقال به پایین" onClick={() => moveScenario(scenario.id, 1)} disabled={index === config.scenarios.length - 1}><ChevronDown size={14} /></button>
                      </span>
                    </div>
                  ))}
                </aside>

                {activeScenario ? (
                  <section className="admin-editor">
                    <div className="admin-editor-heading"><div><span className="admin-kicker">SCENARIO SETTINGS</span><h2>{activeScenario.nameFa}</h2></div><span className={deckValid ? "admin-deck-count valid" : "admin-deck-count invalid"}>{deckTotal} کارت</span></div>
                    <div className="admin-form-grid">
                      <label><span>نام فارسی</span><input className="admin-input" value={activeScenario.nameFa} onChange={(event) => updateScenario(activeScenario.id, (scenario) => ({ ...scenario, nameFa: event.target.value }))} /></label>
                      <label><span>نام انگلیسی</span><input className="admin-input" value={activeScenario.nameEn} onChange={(event) => updateScenario(activeScenario.id, (scenario) => ({ ...scenario, nameEn: event.target.value }))} /></label>
                      <label className="span-two"><span>توضیحات کوتاه</span><input className="admin-input" value={activeScenario.description} onChange={(event) => updateScenario(activeScenario.id, (scenario) => ({ ...scenario, description: event.target.value }))} /></label>
                    </div>
                    <label className="admin-toggle-line"><span><strong>نمایش در صفحه اصلی</strong><small>در صورت خاموش بودن، بازیکنان این سناریو را نمی‌بینند.</small></span><input type="checkbox" checked={activeScenario.enabled !== false} onChange={(event) => updateScenario(activeScenario.id, (scenario) => ({ ...scenario, enabled: event.target.checked }))} /></label>

                    <div className="admin-section-heading role-heading"><div><h3>نقش‌های سناریو</h3><p>تعداد هر نقش را تنظیم کنید. ترکیب نهایی باید بین ۱۰ تا ۲۰ کارت باشد.</p></div></div>
                    <div className="admin-role-table">
                      {activeScenario.roles.map((role) => {
                        const count = deckCount(activeScenario.deck, role.id);
                        return (
                          <div className="admin-role-row" key={role.id}>
                            <input className="admin-input role-name-input" aria-label="نام نقش" value={role.nameFa} onChange={(event) => updateRole(role.id, { nameFa: event.target.value })} />
                            <select className="admin-select" aria-label="تیم نقش" value={role.team} onChange={(event) => updateRole(role.id, { team: event.target.value as "mafia" | "citizen" | "independent" })}>
                              <option value="mafia">مافیا</option><option value="citizen">شهروند</option><option value="independent">مستقل</option>
                            </select>
                            <label className="admin-count-input"><span>کارت</span><input type="number" min="0" max="20" value={count} onChange={(event) => updateDeckCount(role.id, Number(event.target.value))} /></label>
                            <button className="admin-icon-danger" aria-label="حذف نقش" onClick={() => removeRole(role.id)} disabled={activeScenario.id === "target"}><Trash2 size={16} /></button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="admin-add-role">
                      <input className="admin-input" placeholder="نام نقش جدید" value={newRoleName} onChange={(event) => setNewRoleName(event.target.value)} />
                      <select className="admin-select" value={newRoleTeam} onChange={(event) => setNewRoleTeam(event.target.value as "mafia" | "citizen" | "independent")}><option value="mafia">مافیا</option><option value="citizen">شهروند</option><option value="independent">مستقل</option></select>
                      <button className="admin-outline-button" onClick={addRole} disabled={!newRoleName.trim()}><CirclePlus size={15} />افزودن نقش</button>
                    </div>
                    <div className="admin-deck-summary">
                      <div><strong>ترکیب کارت‌ها</strong><span>کارت‌ها از روی تعداد کنار هر نقش ساخته می‌شوند.</span></div>
                      <div className={deckValid ? "admin-deck-total valid" : "admin-deck-total invalid"}>{deckTotal} کارت · بازهٔ مجاز ۱۰ تا ۲۰</div>
                    </div>
                    {activeScenario.id === "target" && <p className="admin-locked-note">قانون تارگت قفل است: یک پدرخوانده و ۹ شهروند ساده، برای حفظ انتقال نقش به سناریوی بعدی.</p>}
                    <div className="admin-editor-footer">
                      <button className="admin-save-button" onClick={saveConfig} disabled={saving || !deckValid}><Save size={16} />ذخیره این تغییرات</button>
                      {activeScenario.id !== "target" && <button className="admin-danger-button" onClick={() => removeScenario(activeScenario.id)}><Trash2 size={15} />حذف سناریو</button>}
                    </div>
                  </section>
                ) : <div className="admin-empty">هیچ سناریویی انتخاب نشده است.</div>}
              </div>
            </motion.section>
          )}

          {tab === "images" && (
            <motion.section key="images" className="admin-content" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-toolbar image-toolbar"><p>برای هر نقش یکتا فقط یک تصویر PNG یا WEBP بارگذاری کنید؛ همان تصویر در تمام سناریوهایی که آن نقش را دارند استفاده می‌شود.</p><span className="admin-image-counter">{uploadedImageCount} تصویر منتشرشده</span></div>
              <div className="admin-image-workspace">
                <div className="admin-image-list">
                  <div className="admin-mini-heading">همه نقش‌ها · {roleChoices.length}</div>
                  {roleChoices.map((choice) => (
                    <button className={selectedRole?.key === choice.key ? "admin-image-role selected" : "admin-image-role"} key={choice.key} onClick={() => setSelectedRoleKey(choice.key)}>
                      <span className="admin-image-thumb">{config.roleImages[choice.key] ? <img src={config.roleImages[choice.key]} alt="" /> : <ImagePlus size={17} />}</span>
                      <span><strong>{choice.role.nameFa}</strong><small>{choice.scenarioNames.join("، ")}</small></span>
                      {config.roleImages[choice.key] ? <Check size={15} className="admin-image-check" /> : <span className="admin-image-missing" />}
                    </button>
                  ))}
                </div>
                <div className="admin-image-detail">
                  {selectedRole ? (
                    <>
                      <span className="admin-kicker">ROLE ARTWORK</span>
                      <h2>{selectedRole.role.nameFa}</h2>
                      <p className="admin-muted">{selectedRole.scenarioNames.join(" · ")}</p>
                      <div className="admin-image-preview">
                        {config.roleImages[selectedRole.key] ? <img src={config.roleImages[selectedRole.key]} alt={selectedRole.role.nameFa} /> : <div className="admin-image-placeholder"><ImagePlus size={36} /><span>تصویری بارگذاری نشده</span></div>}
                      </div>
                      <div className="admin-upload-actions">
                        <label className="admin-primary-button upload-label">
                          <UploadCloud size={17} />{uploading ? "در حال بارگذاری…" : "انتخاب تصویر PNG / WEBP"}
                          <input type="file" accept="image/png,.png,image/webp,.webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file); event.currentTarget.value = ""; }} />
                        </label>
                        {config.roleImages[selectedRole.key] && <button className="admin-danger-button" onClick={removeImage} disabled={uploading}><Trash2 size={15} />حذف تصویر</button>}
                      </div>
                      <div className="admin-image-spec"><strong>استاندارد فایل</strong><span>PNG یا WEBP · ۱۰۲۴ × ۱۰۲۴ پیکسل · حداکثر ۴ مگابایت · نسبت ۱:۱</span></div>
                    </>
                  ) : <div className="admin-empty">نقشی برای مدیریت تصویر وجود ندارد.</div>}
                </div>
              </div>
            </motion.section>
          )}

          {tab === "experience" && (
            <motion.section key="experience" className="admin-content" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-toolbar">
                <p>پوسته رنگی سایت و افکت‌های سینمایی فاز چهار را برای هر سناریو تنظیم کنید. تغییرات پس از ذخیره اعمال می‌شوند.</p>
                <span className="admin-image-counter">PHASE 4 · GAME EXPERIENCE</span>
              </div>
              <div className="admin-experience-grid">
                <section className="admin-experience-card">
                  <span className="admin-kicker">VISUAL THEME</span>
                  <h2>پوسته بصری بازی</h2>
                  <p>یک تم تیره و لوکس برای همه سناریوها انتخاب کنید.</p>
                  <div className="admin-theme-options">
                    <label className={`admin-theme-choice ${(config.experience?.theme ?? "obsidian") === "obsidian" ? "selected" : ""}`}>
                      <input type="radio" name="game-theme" value="obsidian" checked={(config.experience?.theme ?? "obsidian") === "obsidian"} onChange={() => updateExperience({ theme: "obsidian" })} />
                      <span className="admin-theme-swatch obsidian" />
                      <span><strong>Obsidian</strong><small>مشکی زغالی · مسی گرم</small></span>
                    </label>
                    <label className={`admin-theme-choice ${config.experience?.theme === "midnight" ? "selected" : ""}`}>
                      <input type="radio" name="game-theme" value="midnight" checked={config.experience?.theme === "midnight"} onChange={() => updateExperience({ theme: "midnight" })} />
                      <span className="admin-theme-swatch midnight" />
                      <span><strong>Midnight</strong><small>سرمه‌ای عمیق · آبی یخی</small></span>
                    </label>
                    <label className={`admin-theme-choice ${config.experience?.theme === "garnet" ? "selected" : ""}`}>
                      <input type="radio" name="game-theme" value="garnet" checked={config.experience?.theme === "garnet"} onChange={() => updateExperience({ theme: "garnet" })} />
                      <span className="admin-theme-swatch garnet" />
                      <span><strong>Garnet</strong><small>زرشکی تیره · رزگلد</small></span>
                    </label>
                  </div>
                </section>

                <section className="admin-experience-card">
                  <span className="admin-kicker">SCENARIO MOTION</span>
                  <h2>افکت‌های سینمایی فاز چهار</h2>
                  <p>عمق کارت، نورپردازی و بازخورد حرکتی را مستقل از هر سناریو فعال کنید.</p>
                  <div className="admin-motion-list">
                    {config.scenarios.map((scenario) => {
                      const enabled = (config.experience?.phase4ScenarioIds ?? config.scenarios.map((item) => item.id)).includes(scenario.id);
                      return (
                        <label className="admin-motion-row" key={scenario.id}>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(event) => {
                              const current = config.experience?.phase4ScenarioIds ?? config.scenarios.map((item) => item.id);
                              const next = event.target.checked
                                ? [...new Set([...current, scenario.id])]
                                : current.filter((id) => id !== scenario.id);
                              updateExperience({ phase4ScenarioIds: next });
                            }}
                          />
                          <span><strong>{scenario.nameFa}</strong><small>{scenario.deck.length} کارت · {scenario.nameEn}</small></span>
                          <i className={enabled ? "enabled" : ""}>{enabled ? "فعال" : "خاموش"}</i>
                        </label>
                      );
                    })}
                  </div>
                </section>
              </div>
              <p className="admin-experience-note">افکت‌های سینمایی به‌صورت پیش‌فرض برای همه سناریوها، از جمله تارگت، فعال هستند و در همین بخش می‌توانید هر سناریو را مستقل تنظیم کنید.</p>
            </motion.section>
          )}

          {tab === "history" && (
            <motion.section key="history" className="admin-content admin-history-page" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-history-toolbar">
                <div>
                  <span className="admin-kicker">COMPLETED DEALS</span>
                  <h2>آرشیو پخش نقش‌ها</h2>
                  <p>۱۰ بازی آخر؛ برای دیدن تمام سوابق داخل این فهرست پیمایش کنید.</p>
                </div>
                <button className="admin-outline-button" onClick={() => void loadHistory(false)} disabled={historyLoading}>
                  <RefreshCw size={15} className={historyLoading ? "admin-history-spin" : ""} />
                  {historyLoading ? "در حال دریافت…" : "به‌روزرسانی"}
                </button>
              </div>

              {historyError && <div className="admin-history-error">{historyError}</div>}

              {historyLoading && historyRecords.length === 0 ? (
                <div className="admin-empty admin-history-empty">در حال بارگذاری سوابق بازی‌ها…</div>
              ) : historyRecords.length === 0 ? (
                <div className="admin-empty admin-history-empty">
                  <ClipboardList size={30} />
                  <strong>هنوز بازی ثبت‌شده‌ای وجود ندارد.</strong>
                  <span>پس از پایان پخش نقش‌ها، سابقه بازی به‌صورت خودکار در این بخش قرار می‌گیرد.</span>
                </div>
              ) : (
                <div className="admin-history-overview">
                  {historyRecords.slice(0, 10).map((record) => {
                    const assignments = Array.isArray(record.assignments)
                      ? record.assignments.slice().sort((a, b) => a.playerNumber - b.playerNumber)
                      : [];
                    const isExpanded = expandedHistoryId === record.id;
                    return (
                      <article className={`admin-history-overview-card ${isExpanded ? "is-expanded" : ""}`} key={record.id}>
                        <button
                          type="button"
                          className="admin-history-overview-trigger"
                          aria-expanded={isExpanded}
                          aria-controls={`history-details-${record.id}`}
                          onClick={() => setExpandedHistoryId((current) => current === record.id ? null : record.id)}
                        >
                          <span className="admin-history-overview-head">
                            <span className="admin-history-mark"><Swords size={16} /></span>
                            <span className="admin-history-overview-title">
                              <strong>{record.scenarioNameFa}</strong>
                              <small>{formatHistoryDate(record.completedAt)}</small>
                            </span>
                            <span className="admin-history-overview-count">{record.playerCount} بازیکن</span>
                            <span className="admin-history-overview-mode">{record.distributionMode === "sequential" ? "ردیفی" : "انتخاب کارت"}</span>
                            <ChevronDown size={17} className="admin-history-expand-icon" />
                          </span>
                          <span className="admin-history-open-hint">{isExpanded ? "برای بستن جزئیات لمس کنید" : "برای مشاهده ترتیب صندلی‌ها و نقش‌ها لمس کنید"}</span>
                        </button>
                        {isExpanded && (
                          <div className="admin-history-details" id={`history-details-${record.id}`}>
                            <div className="admin-history-details-heading">
                              <strong>جزئیات بازی · {record.scenarioNameFa}</strong>
                              <span>{assignments.length} از {record.playerCount} بازیکن</span>
                            </div>
                            {assignments.length > 0 ? (
                              <div className="admin-history-details-list">
                                {assignments.map((assignment) => (
                                  <div className="admin-history-detail-row" key={assignment.playerNumber}>
                                    <span className="admin-history-detail-number">{assignment.playerNumber}</span>
                                    <strong className="admin-history-detail-player">{assignment.playerName || `بازیکن ${assignment.playerNumber}`}</strong>
                                    <span className="admin-history-detail-role">{assignment.roleNameFa}</span>
                                    <span className={`admin-history-detail-team ${assignment.team}`}>
                                      {assignment.team === "mafia" ? "مافیا" : assignment.team === "independent" ? "مستقل" : "شهروند"}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="admin-history-no-details">این سابقه فقط اطلاعات کلی بازی را دارد و فهرست نقش‌ها در زمان ثبت ذخیره نشده است.</p>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {historyRecords.length > 10 && (
                <p className="admin-history-overview-note">۱۰ بازی اخیر از {historyRecords.length} بازی بارگذاری‌شده نمایش داده می‌شود.</p>
              )}
              {historyNextCursor && (
                <div className="admin-history-overview-footer">
                  <button className="admin-outline-button" onClick={() => void loadHistory(true)} disabled={historyLoading}>
                    {historyLoading ? "در حال دریافت…" : "بارگذاری بازی‌های قدیمی‌تر"}
                    <ChevronDown size={15} />
                  </button>
                </div>
              )}
            </motion.section>
          )}

          {tab === "branding" && (
            <motion.section key="branding" className="admin-content" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <div className="admin-toolbar image-toolbar">
                <p>تصویر کارت مخفی و بنر بالای سایت را مستقل از تصاویر نقش‌ها بارگذاری کنید. هر تصویر پس از بارگذاری فوراً ذخیره و در سایت منتشر می‌شود.</p>
                <span className="admin-image-counter">ذخیره‌سازی خودکار</span>
              </div>
              <div className="admin-branding-grid">
                <section className="admin-branding-card">
                  <div className="admin-branding-heading">
                    <span className="admin-kicker">HIDDEN ROLE CARD</span>
                    <h2>تصویر پشت کارت‌های مخفی</h2>
                    <p>این تصویر به‌جای لوگوی فعلی، پشت کارت بازیکن و پیش از نمایش نقش قرار می‌گیرد.</p>
                  </div>
                  <div className="admin-branding-preview admin-branding-square">
                    <img src={config.hiddenRoleBackgroundImage || "/fox-icon.svg?v=3"} alt="پیش‌نمایش تصویر پشت کارت" />
                    <div className="admin-branding-preview-copy"><strong>نقش آماده است</strong><span>بازیکن نمایش را انتخاب کند.</span></div>
                  </div>
                  <div className="admin-upload-actions">
                    <label className="admin-primary-button upload-label">
                      <UploadCloud size={17} />{uploading ? "در حال بارگذاری…" : "بارگذاری تصویر"}
                      <input type="file" accept="image/png,.png,image/webp,.webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadBrandingImage("hiddenRoleBackgroundImage", file); event.currentTarget.value = ""; }} />
                    </label>
                    {config.hiddenRoleBackgroundImage && <button className="admin-danger-button" onClick={() => void removeBrandingImage("hiddenRoleBackgroundImage")} disabled={uploading}><Trash2 size={15} />بازگشت به پیش‌فرض</button>}
                  </div>
                  <div className="admin-image-spec"><strong>استاندارد پیشنهادی</strong><span>PNG یا WEBP · مربع ۱۰۲۴ × ۱۰۲۴ پیکسل · حداکثر ۴ مگابایت · نسبت ۱:۱</span></div>
                </section>
                <section className="admin-branding-card">
                  <div className="admin-branding-heading">
                    <span className="admin-kicker">SITE BANNER</span>
                    <h2>بنر سربرگ سایت</h2>
                    <p>این تصویر جای لوگوی فعلی روبازی را در نوار بالای صفحه اصلی و صفحات سناریو می‌گیرد.</p>
                  </div>
                  <div className="admin-branding-preview admin-branding-banner">
                    <img src={config.siteBannerImage || "/brand-full.svg"} alt="پیش‌نمایش بنر سایت" />
                  </div>
                  <div className="admin-upload-actions">
                    <label className="admin-primary-button upload-label">
                      <UploadCloud size={17} />{uploading ? "در حال بارگذاری…" : "بارگذاری بنر"}
                      <input type="file" accept="image/png,.png,image/webp,.webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadBrandingImage("siteBannerImage", file); event.currentTarget.value = ""; }} />
                    </label>
                    {config.siteBannerImage && <button className="admin-danger-button" onClick={() => void removeBrandingImage("siteBannerImage")} disabled={uploading}><Trash2 size={15} />بازگشت به پیش‌فرض</button>}
                  </div>
                  <div className="admin-image-spec"><strong>استاندارد پیشنهادی</strong><span>PNG یا WEBP · افقی، نسبت حدود ۴:۱ · پیشنهادی ۱۲۰۰ × ۳۰۰ پیکسل · حداکثر ۴ مگابایت</span></div>
                </section>

                <section className="admin-branding-card">
                  <div className="admin-branding-heading">
                    <span className="admin-kicker">SCENARIO TILE ARTWORK</span>
                    <h2>تصویر کارت‌های سناریو</h2>
                    <p>برای هر سناریو تصویر جداگانه انتخاب کنید. تصویر در کادر همان سناریو در صفحه اصلی نمایش داده می‌شود.</p>
                  </div>
                  {activeScenario ? (
                    <>
                      <label className="admin-scenario-image-select">
                        <span>سناریوی موردنظر</span>
                        <select className="admin-select" value={activeScenario.id} onChange={(event) => setSelectedScenarioId(event.target.value)}>
                          {config.scenarios.map((scenario) => (
                            <option key={scenario.id} value={scenario.id}>{scenario.nameFa}</option>
                          ))}
                        </select>
                      </label>
                      <div
                        className="admin-branding-preview admin-branding-scenario-preview"
                        style={config.scenarioImages[activeScenario.id] ? {
                          backgroundImage: `linear-gradient(145deg, rgba(9,10,12,.7), rgba(9,10,12,.7)), url("${config.scenarioImages[activeScenario.id]}")`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        } : undefined}
                      >
                        <div className="admin-branding-preview-copy">
                          <strong>{activeScenario.nameFa}</strong>
                          <span>{activeScenario.nameEn}</span>
                        </div>
                      </div>
                      <div className="admin-upload-actions">
                        <label className="admin-primary-button upload-label">
                          <UploadCloud size={17} />{uploading ? "در حال بارگذاری…" : "بارگذاری تصویر سناریو"}
                          <input type="file" accept="image/png,.png,image/webp,.webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadScenarioCardImage(activeScenario.id, file); event.currentTarget.value = ""; }} />
                        </label>
                        {config.scenarioImages[activeScenario.id] && (
                          <button className="admin-danger-button" onClick={() => void removeScenarioCardImage(activeScenario.id)} disabled={uploading}>
                            <Trash2 size={15} />حذف تصویر
                          </button>
                        )}
                      </div>
                      <div className="admin-image-spec"><strong>استاندارد پیشنهادی</strong><span>PNG یا WEBP · افقی ۱۲۰۰ × ۶۰۰ پیکسل · حداکثر ۴ مگابایت</span></div>
                    </>
                  ) : <div className="admin-empty">سناریویی برای انتخاب وجود ندارد.</div>}
                </section>

                <section className="admin-branding-card admin-branding-wide">
                  <div className="admin-branding-heading">
                    <span className="admin-kicker">GLOBAL SITE BACKGROUND</span>
                    <h2>پس‌زمینه تمام صفحات سایت</h2>
                    <p>تصویر پشت محتوای صفحه اصلی، سناریوها و پنل مدیریت نمایش داده می‌شود. لایه تیره روی تصویر برای حفظ خوانایی باقی می‌ماند.</p>
                  </div>
                  <div
                    className="admin-branding-preview admin-branding-background-preview"
                    style={config.siteBackgroundImage ? {
                      backgroundImage: `linear-gradient(145deg, rgba(8,8,8,.76), rgba(8,8,8,.72)), url("${config.siteBackgroundImage}")`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    } : undefined}
                  >
                    {!config.siteBackgroundImage && <div className="admin-image-placeholder"><ImagePlus size={32} /><span>تصویر پس‌زمینه بارگذاری نشده است</span></div>}
                    <div className="admin-background-preview-label"><strong>RUBAZI CLUB</strong><span>Site background preview</span></div>
                  </div>
                  <div className="admin-upload-actions">
                    <label className="admin-primary-button upload-label">
                      <UploadCloud size={17} />{uploading ? "در حال بارگذاری…" : "بارگذاری پس‌زمینه سایت"}
                      <input type="file" accept="image/png,.png,image/webp,.webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadBrandingImage("siteBackgroundImage", file); event.currentTarget.value = ""; }} />
                    </label>
                    {config.siteBackgroundImage && (
                      <button className="admin-danger-button" onClick={() => void removeBrandingImage("siteBackgroundImage")} disabled={uploading}>
                        <Trash2 size={15} />بازگشت به پس‌زمینه پیش‌فرض
                      </button>
                    )}
                  </div>
                  <div className="admin-image-spec"><strong>استاندارد پیشنهادی</strong><span>PNG یا WEBP · افقی ۱۹۲۰ × ۱۰۸۰ پیکسل · حداکثر ۴ مگابایت</span></div>
                </section>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {(notice || error) && <div className={error ? "admin-toast error" : "admin-toast"}><span>{error || notice}</span><button aria-label="بستن پیام" onClick={() => { setNotice(""); setError(""); }}><X size={15} /></button></div>}
      </main>
    </div>
  );
}