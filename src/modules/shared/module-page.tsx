type ModulePageProps = {
  title: string;
  description: string;
};

export function ModulePage({ title, description }: ModulePageProps) {
  return (
    <section>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Módulo</p>
          <h1>{title}</h1>
          <p className="page-description">{description}</p>
        </div>
        <span className="status-pill">
          <span className="status-dot" />
          Preparado para configurar
        </span>
      </header>
      <div className="module-note">
        <h2>{title}: espacio de trabajo</h2>
        <p>
          Esta pantalla inicial forma parte del scaffold. Aquí se incorporarán
          los flujos y datos del módulo cuando se definan sus requisitos.
        </p>
      </div>
    </section>
  );
}
