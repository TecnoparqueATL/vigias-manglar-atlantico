'use client';

import { ShieldCheck } from 'lucide-react';
import TableroCRA from '@/components/TableroCRA';
import { useApp } from '@/lib/AppContext';
import type { ReglasCRA, SectorResumen } from '@/lib/types';

interface Props {
  sectores: SectorResumen[];
  reglas: ReglasCRA | null;
}

export default function CRAView({ sectores, reglas }: Props) {
  const { reportes, manglarGeo, riesgoGeo, refrescarReportes, notify } = useApp();

  return (
    <section className="space-y-6">
      <div className="border-l-4 border-[var(--acento)] pl-4">
        <h2 className="titulo-1 text-[var(--tinta)] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
          Panel de control C.R.A.
        </h2>
        <p className="cuerpo-chico text-[var(--tinta-suave)]">
          Seguimiento de expedientes ciudadanos, validación y descarga de datos abiertos.
        </p>
      </div>

      <TableroCRA
        reportes={reportes}
        reglasCra={reglas}
        sectores={sectores}
        manglarGeo={manglarGeo}
        riesgoGeo={riesgoGeo}
        onRefresh={refrescarReportes}
        onNotify={notify}
      />
    </section>
  );
}
