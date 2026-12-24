export default function PlatformPage() {
  return (
    <section>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Administración global</p>
          <h1>Plataforma</h1>
          <p className="page-description">
            Gestiona las empresas y la configuración global del sistema.
          </p>
        </div>
      </header>
      <div className="module-note">
        <h2>Panel de superadmin</h2>
        <p>
          El acceso está limitado al rol superadmin. La gestión de empresas y
          otras herramientas globales se incorporarán en las siguientes etapas.
        </p>
      </div>
    </section>
  );
}
