// Tabs de filtro por estado, estilo HyperUI (hyperui.dev/components/application-ui/navigation/tabs):
// barra con subrayado inferior, pestaña activa en negro de marca. Reemplaza los <select> de
// estado del panel para el patron tipo Inbox. Hace scroll horizontal en pantallas chicas.
//
// Uso:  <StatusTabs ariaLabel="Filtrar por estado" value={estado} onChange={setEstado} tabs={[
//         { value: '', label: 'Todos' }, { value: 'PENDIENTE', label: 'Pendientes' },
//       ]} />

export interface StatusTab {
  value: string;
  label: string;
}

interface StatusTabsProps {
  tabs: StatusTab[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}

export function StatusTabs({ tabs, value, onChange, ariaLabel }: StatusTabsProps) {
  return (
    <div className="overflow-x-auto overflow-y-hidden border-b border-[#e5e5e5]">
      <nav aria-label={ariaLabel} className="flex min-w-max gap-6">
        {tabs.map(tab => {
          const activa = tab.value === value;
          return (
            <button
              key={tab.value || 'todos'}
              type="button"
              onClick={() => onChange(tab.value)}
              aria-current={activa ? 'page' : undefined}
              className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-1 py-3 text-sm font-medium transition-colors ${
                activa
                  ? 'border-[#111111] text-[#111111]'
                  : 'border-transparent text-[#6b6b6b] hover:border-[#d4d4d4] hover:text-[#111111]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
