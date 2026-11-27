-- =============================================================================
-- ManglarHack Atlántico 2026 — Esquema PostgreSQL (manglar_db)
-- Cumple con NOTAS/TAREAS_BACKEND_FRONTEND.md (Módulo B1) y ADR-002
-- =============================================================================

-- 1. Sectores oficiales de manglar del departamento del Atlántico (C.R.A.)
CREATE TABLE IF NOT EXISTS sectores_manglar (
    id VARCHAR(50) PRIMARY KEY,
    zona_numero INT UNIQUE NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    hectareas NUMERIC(10, 2) NOT NULL DEFAULT 0,
    hectareas_segura NUMERIC(10, 2) DEFAULT 0,
    hectareas_perdida NUMERIC(10, 2) DEFAULT 0,
    hectareas_ganancia NUMERIC(10, 2) DEFAULT 0,
    altura_mediana_m NUMERIC(6, 2),
    carbono_tc NUMERIC(12, 2),
    nivel_riesgo VARCHAR(30) DEFAULT 'medio',
    riesgo_indice NUMERIC(5, 3),
    centro_lat NUMERIC(10, 6),
    centro_lon NUMERIC(10, 6),
    bbox_geojson JSONB,
    poligono_geojson JSONB,
    actualizado_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Parches críticos de riesgo y sequía (sembrados desde parches_riesgo.geojson)
CREATE TABLE IF NOT EXISTS parches_riesgo (
    id SERIAL PRIMARY KEY,
    parche_codigo INT NOT NULL,
    sector_id VARCHAR(50) REFERENCES sectores_manglar(id) ON DELETE SET NULL,
    nombre VARCHAR(150),
    hectareas NUMERIC(10, 2),
    indice_riesgo NUMERIC(5, 3),
    amenaza NUMERIC(5, 3),
    vulnerabilidad NUMERIC(5, 3),
    causa_principal VARCHAR(100),
    poligono_geojson JSONB,
    UNIQUE (parche_codigo, nombre)
);

-- 3. Reportes ciudadanos georreferenciados (online + sincronización offline PWA)
CREATE TABLE IF NOT EXISTS reportes_ciudadanos (
    id SERIAL PRIMARY KEY,
    client_uuid VARCHAR(80) UNIQUE,
    radicado_local VARCHAR(80),
    timestamp_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    creado_offline_at TIMESTAMP WITH TIME ZONE,
    latitud NUMERIC(10, 7) NOT NULL,
    longitud NUMERIC(10, 7) NOT NULL,
    precision_gps NUMERIC(8, 2),
    sector_id VARCHAR(50) REFERENCES sectores_manglar(id) ON DELETE SET NULL,
    dentro_poligono BOOLEAN NOT NULL DEFAULT FALSE,
    distancia_manglar_m NUMERIC(10, 2),
    prioridad VARCHAR(20) NOT NULL DEFAULT 'MEDIA', -- 'ALTA', 'MEDIA', 'CONTROLADA', 'FUERA_DE_ZONA'
    severidad VARCHAR(20) DEFAULT 'normal', -- 'normal', 'media', 'critica'
    categoria VARCHAR(60) NOT NULL,
    descripcion TEXT,
    foto_base64_o_path TEXT,
    foto_hash VARCHAR(64),
    perfil_actor VARCHAR(40) DEFAULT 'ciudadano', -- 'ciudadano', 'comunidad', 'pescador', 'colegio_prae', 'turista', 'entidad'
    nombre_actor VARCHAR(150),
    institucion VARCHAR(150),
    anonimo BOOLEAN DEFAULT TRUE,
    contacto_privado VARCHAR(150), -- NO se expone en exportadores abiertos (Ley 1581/2012)
    reportes_cercanos_48h INT DEFAULT 0,
    corroboracion_clima JSONB,
    estado_expediente VARCHAR(30) NOT NULL DEFAULT 'recibido', -- 'recibido', 'validado', 'en_inspeccion', 'atendido', 'descartado'
    notas_cra TEXT,
    actualizado_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reportes_estado ON reportes_ciudadanos(estado_expediente);
CREATE INDEX IF NOT EXISTS idx_reportes_sector ON reportes_ciudadanos(sector_id);
CREATE INDEX IF NOT EXISTS idx_reportes_categoria ON reportes_ciudadanos(categoria);
CREATE INDEX IF NOT EXISTS idx_reportes_fecha ON reportes_ciudadanos(timestamp_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_reportes_foto_hash ON reportes_ciudadanos(foto_hash);

-- 4. Análisis de validación por IA (DeepSeek Vision — Capa 2 ADR-002)
CREATE TABLE IF NOT EXISTS analisis_ia (
    id SERIAL PRIMARY KEY,
    reporte_id INT UNIQUE NOT NULL REFERENCES reportes_ciudadanos(id) ON DELETE CASCADE,
    es_manglar BOOLEAN,
    coincide_reporte BOOLEAN,
    es_spam BOOLEAN DEFAULT FALSE,
    tipo_amenaza VARCHAR(60),
    elementos_visibles JSONB DEFAULT '[]'::jsonb,
    score_confianza INT CHECK (score_confianza BETWEEN 0 AND 100),
    motivo TEXT,
    modelo_usado VARCHAR(80),
    respuesta_ia_raw JSONB,
    creado_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Telemetría ambiental en tiempo real (Open-Meteo Weather + Marine)
CREATE TABLE IF NOT EXISTS telemetria_ambiental (
    id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sector_id VARCHAR(50) NOT NULL REFERENCES sectores_manglar(id) ON DELETE CASCADE,
    temperatura NUMERIC(6, 2),
    humedad NUMERIC(6, 2),
    precipitacion NUMERIC(8, 2),
    viento NUMERIC(6, 2),
    radiacion NUMERIC(8, 2),
    oleaje NUMERIC(6, 2),
    indice_estres INT CHECK (indice_estres BETWEEN 0 AND 100),
    nivel_alerta_clima VARCHAR(30),
    raw_json JSONB
);

CREATE INDEX IF NOT EXISTS idx_telemetria_sector_ts ON telemetria_ambiental(sector_id, timestamp DESC);
