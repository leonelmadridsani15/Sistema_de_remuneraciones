export function PageSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Cargando contenido"
      className="page-skeleton"
      role="status"
    >
      <div className="skeleton-heading">
        <div className="skeleton-block skeleton-eyebrow" />
        <div className="skeleton-block skeleton-title" />
        <div className="skeleton-block skeleton-description" />
      </div>
      <div className="page-skeleton-cards">
        <div className="skeleton-block skeleton-card" />
        <div className="skeleton-block skeleton-card" />
        <div className="skeleton-block skeleton-card" />
      </div>
      <div className="skeleton-block skeleton-page-panel" />
    </section>
  );
}
