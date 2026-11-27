/**
 * Extractor de metadatos geográficos EXIF para fotografías (JPEG/HEIC)
 * Opera 100% en el navegador del cliente de forma offline y sin librerías pesadas.
 */

export interface ExifGeoData {
  tieneUbicacion: boolean;
  latitud?: number;
  longitud?: number;
  altitud?: number;
  fechaCaptura?: string;
  origen: 'metadatos_foto';
}

function parseRationals3(
  view: DataView,
  offset: number,
  littleEndian: boolean
): [number, number, number] | null {
  if (offset + 24 > view.byteLength) return null;
  const result: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const num = view.getUint32(offset + i * 8, littleEndian);
    const den = view.getUint32(offset + i * 8 + 4, littleEndian);
    result[i] = den !== 0 ? num / den : 0;
  }
  return result;
}

function formatearFechaExif(raw: string): string {
  // Formato EXIF: "YYYY:MM:DD HH:MM:SS" -> "DD/MM/YYYY HH:MM"
  const partes = raw.trim().split(' ');
  if (partes.length >= 2) {
    const [y, m, d] = partes[0].split(':');
    const [hh, mm] = partes[1].split(':');
    if (y && m && d && hh && mm) {
      return `${d}/${m}/${y} ${hh}:${mm}`;
    }
  }
  return raw;
}

function parseTiffHeader(view: DataView, tiffOffset: number): ExifGeoData | null {
  if (tiffOffset + 8 > view.byteLength) return null;

  const byteOrder = view.getUint16(tiffOffset, false);
  let littleEndian = false;
  if (byteOrder === 0x4949) {
    littleEndian = true; // "II" (Intel - Little Endian)
  } else if (byteOrder === 0x4d4d) {
    littleEndian = false; // "MM" (Motorola - Big Endian)
  } else {
    return null;
  }

  // Comprobar número mágico 42 (0x002A)
  if (view.getUint16(tiffOffset + 2, littleEndian) !== 0x002a) return null;

  const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);
  if (firstIfdOffset < 8) return null;

  let ifdOffset = tiffOffset + firstIfdOffset;
  let gpsIfdOffset: number | null = null;
  let exifIfdOffset: number | null = null;

  if (ifdOffset + 2 > view.byteLength) return null;
  const numEntries = view.getUint16(ifdOffset, littleEndian);
  ifdOffset += 2;

  // Recorrer IFD0 buscando punteros a GPSInfo (0x8825) y ExifIFD (0x8769)
  for (let i = 0; i < numEntries && ifdOffset + 12 <= view.byteLength; i++) {
    const tag = view.getUint16(ifdOffset, littleEndian);
    if (tag === 0x8825) {
      gpsIfdOffset = tiffOffset + view.getUint32(ifdOffset + 8, littleEndian);
    } else if (tag === 0x8769) {
      exifIfdOffset = tiffOffset + view.getUint32(ifdOffset + 8, littleEndian);
    }
    ifdOffset += 12;
  }

  // Extraer fecha y hora original si existe ExifIFD
  let fechaCaptura: string | undefined = undefined;
  if (exifIfdOffset && exifIfdOffset + 2 <= view.byteLength) {
    const numExifEntries = view.getUint16(exifIfdOffset, littleEndian);
    let eOffset = exifIfdOffset + 2;
    for (let i = 0; i < numExifEntries && eOffset + 12 <= view.byteLength; i++) {
      const tag = view.getUint16(eOffset, littleEndian);
      if (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) {
        // DateTimeOriginal o DateTimeDigitized o DateTime
        const valOffset = tiffOffset + view.getUint32(eOffset + 8, littleEndian);
        if (valOffset + 19 <= view.byteLength) {
          let str = '';
          for (let j = 0; j < 19; j++) {
            str += String.fromCharCode(view.getUint8(valOffset + j));
          }
          fechaCaptura = formatearFechaExif(str);
        }
      }
      eOffset += 12;
    }
  }

  // Si no hay bloque GPS, retornar al menos la fecha si existiese
  if (!gpsIfdOffset || gpsIfdOffset + 2 > view.byteLength) {
    return fechaCaptura ? { tieneUbicacion: false, fechaCaptura, origen: 'metadatos_foto' } : null;
  }

  const numGpsEntries = view.getUint16(gpsIfdOffset, littleEndian);
  let gOffset = gpsIfdOffset + 2;

  let latRef: string | null = null;
  let latCoords: [number, number, number] | null = null;
  let lonRef: string | null = null;
  let lonCoords: [number, number, number] | null = null;
  let altitude: number | null = null;

  for (let i = 0; i < numGpsEntries && gOffset + 12 <= view.byteLength; i++) {
    const tag = view.getUint16(gOffset, littleEndian);
    if (tag === 0x0001) {
      // GPSLatitudeRef ('N' o 'S')
      latRef = String.fromCharCode(view.getUint8(gOffset + 8)).toUpperCase();
    } else if (tag === 0x0002) {
      // GPSLatitude (3 racionales: grados, minutos, segundos)
      const valOffset = tiffOffset + view.getUint32(gOffset + 8, littleEndian);
      latCoords = parseRationals3(view, valOffset, littleEndian);
    } else if (tag === 0x0003) {
      // GPSLongitudeRef ('E' o 'W')
      lonRef = String.fromCharCode(view.getUint8(gOffset + 8)).toUpperCase();
    } else if (tag === 0x0004) {
      // GPSLongitude (3 racionales: grados, minutos, segundos)
      const valOffset = tiffOffset + view.getUint32(gOffset + 8, littleEndian);
      lonCoords = parseRationals3(view, valOffset, littleEndian);
    } else if (tag === 0x0006) {
      // GPSAltitude
      const valOffset = tiffOffset + view.getUint32(gOffset + 8, littleEndian);
      if (valOffset + 8 <= view.byteLength) {
        const num = view.getUint32(valOffset, littleEndian);
        const den = view.getUint32(valOffset + 4, littleEndian);
        if (den !== 0) altitude = num / den;
      }
    }
    gOffset += 12;
  }

  if (latCoords && lonCoords) {
    let lat = latCoords[0] + latCoords[1] / 60 + latCoords[2] / 3600;
    let lon = lonCoords[0] + lonCoords[1] / 60 + lonCoords[2] / 3600;

    if (latRef === 'S') lat = -lat;
    if (lonRef === 'W') lon = -lon;

    // Validación geográfica de coordenadas válidas
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return {
        tieneUbicacion: true,
        latitud: Number(lat.toFixed(6)),
        longitud: Number(lon.toFixed(6)),
        altitud: altitude ? Math.round(altitude) : undefined,
        fechaCaptura,
        origen: 'metadatos_foto',
      };
    }
  }

  return fechaCaptura ? { tieneUbicacion: false, fechaCaptura, origen: 'metadatos_foto' } : null;
}

/**
 * Lee un archivo de imagen en el cliente y extrae sus coordenadas GPS EXIF si existen.
 */
export async function extraerMetadatosExif(file: File): Promise<ExifGeoData | null> {
  try {
    // Solo procesar si es JPEG / TIFF o archivo con cabecera de imagen
    // Leer los primeros 128 KB, suficiente para abarcar la cabecera EXIF / APP1
    const slice = file.slice(0, 131072);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);

    if (view.byteLength < 16) return null;

    // Verificar JPEG SOI (0xFFD8)
    if (view.getUint16(0, false) === 0xffd8) {
      let offset = 2;
      const length = view.byteLength;

      while (offset < length - 4) {
        const marker = view.getUint16(offset, false);
        offset += 2;

        if (marker === 0xffe1) {
          // Marcador APP1 encontrado
          const app1Length = view.getUint16(offset, false);
          offset += 2;

          // Verificar cadena de identificación "Exif\0\0"
          if (
            view.getUint8(offset) === 0x45 && // E
            view.getUint8(offset + 1) === 0x78 && // x
            view.getUint8(offset + 2) === 0x69 && // i
            view.getUint8(offset + 3) === 0x66 && // f
            view.getUint8(offset + 4) === 0x00 &&
            view.getUint8(offset + 5) === 0x00
          ) {
            return parseTiffHeader(view, offset + 6);
          }
          offset += app1Length - 2;
        } else if ((marker & 0xff00) === 0xff00 && marker !== 0xffd8 && marker !== 0xffda) {
          // Otro marcador JPEG, saltar su longitud
          const markerLength = view.getUint16(offset, false);
          offset += markerLength;
        } else {
          break;
        }
      }
    }

    return null;
  } catch (err) {
    console.warn('[EXIF] No se pudo leer metadatos de la imagen:', err);
    return null;
  }
}
