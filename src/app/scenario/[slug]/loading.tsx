export default function ScenarioLoading() {
  return (
    <main className="app-shell scenario-route-loading">
      <div className="scenario-loading-card" role="status" aria-live="polite">
        <span className="scenario-loading-spinner" aria-hidden="true" />
        <p className="eyebrow">RUBAZI CLUB</p>
        <h1>در حال آماده‌سازی سناریو</h1>
        <p>تصاویر و نقش‌های این سناریو در حال بارگذاری هستند.</p>
      </div>
    </main>
  );
}
