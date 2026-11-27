export interface PuntoReferenciaPesquero {
  id: string;
  nombre: string;
  sector_id: string;
  sector_nombre: string;
  lat: number;
  lon: number;
  descripcion: string;
  cofradia_pesquera?: string;
  palabras_clave: string[];
}

export const PUNTOS_REFERENCIA_PESQUEROS: PuntoReferenciaPesquero[] = [
  // Sector 1: Mallorquín – Bocas de Ceniza
  {
    id: 'tajamar_bocas_ceniza',
    nombre: 'Tajamar Occidental – Bocas de Ceniza',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0452,
    lon: -74.8564,
    descripcion: 'Desembocadura del Río Magdalena y espolones de pesca',
    cofradia_pesquera: 'Cooperativa de Pescadores de Las Flores',
    palabras_clave: ['tajamar', 'bocas de ceniza', 'ceniza', 'espolon', 'espolones', 'rio magdalena'],
  },
  {
    id: 'cano_ahuyama_flores',
    nombre: 'Caño de la Ahuyama – Barrio Las Flores',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0289,
    lon: -74.8712,
    descripcion: 'Punto de atraque de botes y canoas artesanales',
    cofradia_pesquera: 'Asociación de Pescadores Las Flores',
    palabras_clave: ['ahuyama', 'las flores', 'cano ahuyama', 'embarcadero', 'caseta las flores'],
  },
  {
    id: 'puerto_mocho',
    nombre: 'Playa Puerto Mocho – Manglar de Riberas',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.041,
    lon: -74.851,
    descripcion: 'Playa de pescadores tradicionales y manglares periféricos',
    cofradia_pesquera: 'Vigías de Puerto Mocho',
    palabras_clave: ['puerto mocho', 'mocho', 'playa mocho', 'tren turistico'],
  },
  {
    id: 'cienaga_central_mallorquin',
    nombre: 'Ciénaga Central Mallorquín – Mangle Rojo',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0375,
    lon: -74.864,
    descripcion: 'Zona núcleo de pesca de lisa, lebranche y mojarra lora',
    cofradia_pesquera: 'Ecoparque Comunitario Mallorquín',
    palabras_clave: ['mallorquin', 'la cienaga', 'ecoparque', 'mangle rojo', 'sendero'],
  },

  // Sector 2: Puerto Colombia – Balboa – Puerto Velero
  {
    id: 'cienaga_balboa',
    nombre: 'Ciénaga de Balboa – Estuario Manglar',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.9892,
    lon: -74.958,
    descripcion: 'Cuerpo de agua estuarino y banco de moluscos y cangrejo azul',
    cofradia_pesquera: 'Asociación de Pescadores de Balboa',
    palabras_clave: ['balboa', 'cienaga balboa', 'manglar balboa', 'cangrejo'],
  },
  {
    id: 'muelle_puerto_colombia',
    nombre: 'Antiguo Muelle – Playas de Puerto Colombia',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.991,
    lon: -74.964,
    descripcion: 'Zona de desembarque histórico y caños de amortiguamiento',
    cofradia_pesquera: 'Asopesca Puerto Colombia',
    palabras_clave: ['muelle', 'puerto colombia', 'asopesca', 'playa puerto'],
  },
  {
    id: 'ensenada_puerto_velero',
    nombre: 'Ensenada de Puerto Velero – Laguna de Manglar',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.9234,
    lon: -75.0345,
    descripcion: 'Refugio de embarcaciones y bosques de mangle botoncillo',
    cofradia_pesquera: 'Comunidad Pesquera Puerto Velero',
    palabras_clave: ['puerto velero', 'velero', 'ensenada', 'laguna velero'],
  },
  {
    id: 'cano_nisperal',
    nombre: 'Caño Nisperal – Sector Salgar',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.954,
    lon: -74.992,
    descripcion: 'Conexión hídrica entre humedales y manglar de Salgar',
    cofradia_pesquera: 'Vigías de Salgar',
    palabras_clave: ['salgar', 'nisperal', 'cano nisperal', 'castillo salgar'],
  },

  // Sector 3: Tubará – Juan de Acosta
  {
    id: 'ensenada_palmarito',
    nombre: 'Ensenada Palmarito – Caño Dulce',
    sector_id: 'tubara_juan_acosta',
    sector_nombre: 'Tubará – Juan de Acosta',
    lat: 10.8912,
    lon: -75.0512,
    descripcion: 'Parche de mangle seco y zona de pesca con trasmallo',
    cofradia_pesquera: 'Pescadores de Tubará',
    palabras_clave: ['palmarito', 'tubara', 'cano dulce', 'playa palmarito'],
  },
  {
    id: 'salinas_del_rey',
    nombre: 'Salinas del Rey – Caño Chiquito',
    sector_id: 'tubara_juan_acosta',
    sector_nombre: 'Tubará – Juan de Acosta',
    lat: 10.8423,
    lon: -75.1234,
    descripcion: 'Boca de caño chiquito y cordón dunar con mangle',
    cofradia_pesquera: 'Comité de Pescadores Salinas del Rey',
    palabras_clave: ['salinas del rey', 'juan de acosta', 'cano chiquito', 'las salinas'],
  },
  {
    id: 'santa_veronica',
    nombre: 'Playas de Santa Verónica – Riberas Estuarinas',
    sector_id: 'tubara_juan_acosta',
    sector_nombre: 'Tubará – Juan de Acosta',
    lat: 10.865,
    lon: -75.085,
    descripcion: 'Desembocaduras de arroyos estacionales con manglares costeros',
    cofradia_pesquera: 'Asociación Pesquera Santa Verónica',
    palabras_clave: ['santa veronica', 'veronica', 'arroyo', 'boca arroyo'],
  },

  // Sector 4: Totumo – Astilleros – Galerazamba
  {
    id: 'cienaga_totumo_isla_cocos',
    nombre: 'Ciénaga del Totumo – Isla Los Cocos',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.7512,
    lon: -75.2289,
    descripcion: 'Laguna interior con mangle zaragoza y pesca de sábalo',
    cofradia_pesquera: 'Asociación de Pescadores Ciénaga del Totumo',
    palabras_clave: ['totumo', 'cienaga totumo', 'isla cocos', 'volcan totumo'],
  },
  {
    id: 'salinas_galerazamba',
    nombre: 'Salinas de Galerazamba – Mangle Negro',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.789,
    lon: -75.2512,
    descripcion: 'Lagunas salobres y canales hipersalinos con mangle negro',
    cofradia_pesquera: 'Comunidad Artesanal Galerazamba',
    palabras_clave: ['galerazamba', 'salinas galerazamba', 'mangle negro', 'mar rosado'],
  },
  {
    id: 'boca_astilleros',
    nombre: 'Boca de Astilleros – Límite Departamental',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.734,
    lon: -75.215,
    descripcion: 'Canales de marea y mangle en zona fronteriza',
    cofradia_pesquera: 'Pescadores de Astilleros',
    palabras_clave: ['astilleros', 'boca astilleros', 'limite'],
  },
];

export function buscarPuntoReferencia(texto: string): PuntoReferenciaPesquero {
  const t = texto.toLowerCase();
  for (const p of PUNTOS_REFERENCIA_PESQUEROS) {
    if (t.includes(p.id) || t.includes(p.nombre.toLowerCase())) return p;
    for (const kw of p.palabras_clave) {
      if (t.includes(kw)) return p;
    }
  }
  // Default a Mallorquín Central si no especifica
  return PUNTOS_REFERENCIA_PESQUEROS[3];
}

export function extraerCategoriaSMS(texto: string): {
  categoria: string;
  prioridad: 'ALTA' | 'MEDIA' | 'REVISION';
} {
  const t = texto.toLowerCase();

  if (t.includes('tala') || t.includes('talar') || t.includes('motosierra') || t.includes('hacha') || t.includes('cortaron')) {
    return { categoria: 'Tala de mangle', prioridad: 'ALTA' };
  }
  if (t.includes('quema') || t.includes('fuego') || t.includes('humo') || t.includes('incendio') || t.includes('ceniza')) {
    return { categoria: 'Quema / Conato de incendio', prioridad: 'ALTA' };
  }
  if (t.includes('peces') || t.includes('pescado') || t.includes('muertos') || t.includes('mortandad') || t.includes('flotando')) {
    return { categoria: 'Mortandad de fauna / peces', prioridad: 'ALTA' };
  }
  if (t.includes('relleno') || t.includes('escombro') || t.includes('volqueta') || t.includes('cemento') || t.includes('tierra')) {
    return { categoria: 'Relleno o escombros', prioridad: 'ALTA' };
  }
  if (t.includes('taponado') || t.includes('bloqueado') || t.includes('trancado') || t.includes('sedimento') || t.includes('cano seco')) {
    return { categoria: 'Taponamiento de caño', prioridad: 'MEDIA' };
  }
  if (t.includes('petroleo') || t.includes('aceite') || t.includes('gasolina') || t.includes('quimico') || t.includes('vertimiento')) {
    return { categoria: 'Contaminación hídrica / vertimiento', prioridad: 'ALTA' };
  }
  if (t.includes('basura') || t.includes('plastico') || t.includes('desecho') || t.includes('botadero')) {
    return { categoria: 'Basura / Residuos sólidos', prioridad: 'MEDIA' };
  }

  return { categoria: 'Alerta Comunitaria de Pescadores', prioridad: 'MEDIA' };
}

export function generarMensajeConfirmacionSMS(expediente: string, puntoNombre: string): string {
  return `C.R.A. informa: Denuncia radicada como ${expediente}. Sector: ${puntoNombre}. Un inspector ambiental evaluara la novedad. Gracias por proteger el manglar del Atlantico.`;
}
