'use client';

import FormularioReporte from '@/components/FormularioReporte';
import { useApp } from '@/lib/AppContext';
import type { ReporteCiudadano, SectorResumen } from '@/lib/types';

interface Props {
  sectores: SectorResumen[];
}

export default function ReportarView({ sectores }: Props) {
  const {
    reportes,
    manglarGeo,
    riesgoGeo,
    prioridadesGeo,
    refrescarReportes,
    sincronizarPendientes,
    notify,
  } = useApp();

  const handleSaved = async (_reporte: ReporteCiudadano) => {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      await sincronizarPendientes();
      notify('Reporte enviado y sincronizado con la C.R.A.', 'ok');
    } else {
      await refrescarReportes();
      notify('Reporte guardado sin conexión. Se enviará al recuperar señal.', 'warn');
    }
  };

  return (
    <section className="max-w-4xl mx-auto">
      <FormularioReporte
        sectores={sectores}
        manglarGeo={manglarGeo}
        riesgoGeo={riesgoGeo}
        prioridadesGeo={prioridadesGeo}
        totalReportes={reportes.length}
        reportes={reportes}
        onSaved={handleSaved}
        onNotify={notify}
      />
    </section>
  );
}
