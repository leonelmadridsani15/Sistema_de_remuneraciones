export function DashboardSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Cargando resumen ejecutivo"
      className="executive-dashboard dashboard-skeleton"
      role="status"
    >
      <div className="skeleton-heading">
        <div className="skeleton-block skeleton-eyebrow" />
        <div className="skeleton-block skeleton-title" />
        <div className="skeleton-block skeleton-description" />
      </div>
      <div className="dashboard-kpi-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="dashboard-kpi skeleton-card" key={index}>
            <div className="skeleton-block skeleton-kpi-label" />
            <div className="skeleton-block skeleton-kpi-value" />
            <div className="skeleton-block skeleton-kpi-detail" />
          </div>
        ))}
      </div>
      <div className="dashboard-analytics-grid">
        <div className="dashboard-panel skeleton-panel">
          <div className="skeleton-block skeleton-panel-title" />
          <div className="skeleton-block skeleton-chart" />
        </div>
        <div className="dashboard-panel skeleton-panel">
          <div className="skeleton-block skeleton-panel-title" />
          <div className="skeleton-block skeleton-chart" />
        </div>
      </div>
      <div className="dashboard-analytics-grid">
        <div className="dashboard-panel skeleton-panel">
          <div className="skeleton-block skeleton-panel-title" />
          <div className="skeleton-block skeleton-chart" />
        </div>
        <div className="dashboard-panel skeleton-panel">
          <div className="skeleton-block skeleton-panel-title" />
          <div className="skeleton-block skeleton-alert-row" />
          <div className="skeleton-block skeleton-alert-row" />
          <div className="skeleton-block skeleton-alert-row" />
        </div>
      </div>
    </section>
  );
}
