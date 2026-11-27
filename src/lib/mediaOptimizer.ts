'use client';

export interface ImagenOptimizada {
  dataUrl: string;
  pesoOriginalKB: number;
  pesoOptimizadoKB: number;
  ahorroPct: number;
  formato: string;
  ancho: number;
  alto: number;
}

export interface VideoOptimizado {
  dataUrl: string;
  duracion: number;
  pesoOriginalKB: number;
  pesoOptimizadoKB: number;
  ahorroPct: number;
  optimizado: boolean;
}

function dataUrlSizeKB(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  const b64Len = idx >= 0 ? dataUrl.length - idx - 1 : dataUrl.length;
  return Math.max(1, Math.round((b64Len * 3) / 4 / 1024));
}

function soportaWebP(): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/**
 * Optimiza imágenes en el navegador antes de guardar en IndexedDB o subir al servidor.
 * - Redimensiona a máx 1080px (lado mayor)
 * - Convierte a WebP (o JPEG si el navegador no soporta WebP)
 * - Compresión adaptativa en 2 pasadas para mantener fotos < 220 KB (carga instantánea en 3G)
 */
export function optimizarImagen(
  file: File,
  opciones: { maxDimension?: number; calidad?: number; objetivoKB?: number } = {}
): Promise<ImagenOptimizada> {
  const maxDim = opciones.maxDimension ?? 1080;
  const calidadInicial = opciones.calidad ?? 0.72;
  const objetivoKB = opciones.objetivoKB ?? 220;
  const pesoOriginalKB = Math.max(1, Math.round(file.size / 1024));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.onload = () => {
        const mayor = Math.max(img.width, img.height);
        const scale = Math.min(1, maxDim / (mayor || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas no disponible'));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        const mime = soportaWebP() ? 'image/webp' : 'image/jpeg';
        let dataUrl = canvas.toDataURL(mime, calidadInicial);
        let pesoOptKB = dataUrlSizeKB(dataUrl);

        // Segunda pasada adaptativa si sigue pesando más de objetivoKB
        if (pesoOptKB > objetivoKB) {
          const secondPass = canvas.toDataURL(mime, 0.56);
          const secondKB = dataUrlSizeKB(secondPass);
          if (secondKB < pesoOptKB) {
            dataUrl = secondPass;
            pesoOptKB = secondKB;
          }
        }

        const ahorroPct = Math.max(0, Math.round((1 - pesoOptKB / Math.max(1, pesoOriginalKB)) * 100));
        resolve({
          dataUrl,
          pesoOriginalKB,
          pesoOptimizadoKB: pesoOptKB,
          ahorroPct,
          formato: mime === 'image/webp' ? 'WebP' : 'JPEG',
          ancho: w,
          alto: h,
        });
      };
      img.src = String(ev.target?.result);
    };
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('Error leyendo archivo multimedia'));
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(blob);
  });
}

/**
 * Valida duración (<= 10.5s) y comprime videos pesados en cliente usando Canvas + MediaRecorder
 * (máx 640px ancho, 20 fps, ~650 kbps) para que pesen ~500 KB - 1.2 MB en vez de 15-30 MB.
 */
export async function optimizarVideo(
  file: File,
  opciones: { maxDuracionSeg?: number; maxAncho?: number; bitrateBps?: number } = {}
): Promise<VideoOptimizado> {
  const maxDuracion = opciones.maxDuracionSeg ?? 10.5;
  const maxAncho = opciones.maxAncho ?? 640;
  const bitrateBps = opciones.bitrateBps ?? 650_000;
  const pesoOriginalKB = Math.max(1, Math.round(file.size / 1024));

  const objectUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('No fue posible leer el archivo de video.'));
    });

    const duracion = video.duration;
    if (!Number.isFinite(duracion) || duracion > maxDuracion) {
      throw new Error(
        `El video dura ${Math.round(duracion || 0)} segundos. La C.R.A. requiere videos cortos de máximo 10 segundos.`
      );
    }

    // Si ya es ligero (< 1.2 MB), evitar recodificación innecesaria
    if (pesoOriginalKB <= 1200 || typeof MediaRecorder === 'undefined') {
      const dataUrl = await blobToDataUrl(file);
      return {
        dataUrl,
        duracion: Math.round(duracion),
        pesoOriginalKB,
        pesoOptimizadoKB: pesoOriginalKB,
        ahorroPct: 0,
        optimizado: false,
      };
    }

    const scale = Math.min(1, maxAncho / (video.videoWidth || maxAncho));
    const w = Math.max(160, Math.round((video.videoWidth || 640) * scale));
    const h = Math.max(120, Math.round((video.videoHeight || 360) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const captureFn = (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream })
      .captureStream;

    if (!ctx || typeof captureFn !== 'function') {
      const dataUrl = await blobToDataUrl(file);
      return {
        dataUrl,
        duracion: Math.round(duracion),
        pesoOriginalKB,
        pesoOptimizadoKB: pesoOriginalKB,
        ahorroPct: 0,
        optimizado: false,
      };
    }

    const preferredMimes = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const stream = captureFn.call(canvas, 20);
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: bitrateBps,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      let rafId = 0;
      const drawFrame = () => {
        if (!video.paused && !video.ended) {
          ctx.drawImage(video, 0, 0, w, h);
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      recorder.onstop = () => {
        cancelAnimationFrame(rafId);
        stream.getTracks().forEach((t) => t.stop());
        resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      };
      recorder.onerror = () => {
        cancelAnimationFrame(rafId);
        stream.getTracks().forEach((t) => t.stop());
        reject(new Error('Error comprimiendo video'));
      };

      video.onended = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };

      recorder.start(250);
      video
        .play()
        .then(() => drawFrame())
        .catch((err) => {
          if (recorder.state !== 'inactive') recorder.stop();
          reject(err);
        });

      // Tope de seguridad (duración + 2s)
      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, Math.ceil((duracion + 2) * 1000));
    });

    // Solo usar la versión recomprimida si realmente ahorró peso
    const useCompressed = compressedBlob.size > 0 && compressedBlob.size < file.size;
    const finalBlob = useCompressed ? compressedBlob : file;
    const dataUrl = await blobToDataUrl(finalBlob);
    const pesoOptimizadoKB = Math.max(1, Math.round(finalBlob.size / 1024));
    const ahorroPct = Math.max(0, Math.round((1 - pesoOptimizadoKB / Math.max(1, pesoOriginalKB)) * 100));

    return {
      dataUrl,
      duracion: Math.round(duracion),
      pesoOriginalKB,
      pesoOptimizadoKB,
      ahorroPct,
      optimizado: useCompressed,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
