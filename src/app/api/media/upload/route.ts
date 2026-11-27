import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

async function optimizeImageWithPython(inputPath: string, outputPath: string): Promise<boolean> {
  const script = `
import sys
from PIL import Image, ImageOps
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src)
im = ImageOps.exif_transpose(im)
if im.mode not in ('RGB', 'L'):
    im = im.convert('RGB')
im.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
im.save(dst, format='WEBP', quality=76, method=4)
`;
  try {
    await execFileAsync('python3', ['-c', script, inputPath, outputPath], { timeout: 10000 });
    return fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'Se requiere el campo file (imagen o video)' }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'El archivo supera el límite máximo de 15 MB' },
        { status: 413 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const mime = (file.type || '').toLowerCase();
    const origKB = Math.max(1, Math.round(buf.length / 1024));

    if (mime.startsWith('image/')) {
      const tmpIn = path.join(UPLOAD_DIR, `tmp_${hash}`);
      const finalName = `img_${hash}.webp`;
      const finalPath = path.join(UPLOAD_DIR, finalName);
      fs.writeFileSync(tmpIn, buf);

      const okOpt = await optimizeImageWithPython(tmpIn, finalPath);
      try {
        fs.unlinkSync(tmpIn);
      } catch {
        // noop
      }

      if (okOpt) {
        const optKB = Math.max(1, Math.round(fs.statSync(finalPath).size / 1024));
        const ahorro = Math.max(0, Math.round((1 - optKB / origKB) * 100));
        return NextResponse.json({
          ok: true,
          tipo: 'imagen',
          url: `/hackaton/api/media/${finalName}`,
          peso_original_kb: origKB,
          peso_optimizado_kb: optKB,
          ahorro_pct: ahorro,
          formato: 'image/webp',
        });
      }

      const fallbackExt = mime.includes('png') ? 'png' : 'jpg';
      const fallbackName = `img_${hash}.${fallbackExt}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, fallbackName), buf);
      return NextResponse.json({
        ok: true,
        tipo: 'imagen',
        url: `/hackaton/api/media/${fallbackName}`,
        peso_original_kb: origKB,
        peso_optimizado_kb: origKB,
        ahorro_pct: 0,
        formato: mime,
      });
    }

    if (mime.startsWith('video/')) {
      const ext = mime.includes('webm') ? 'webm' : 'mp4';
      const finalName = `vid_${hash}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, finalName), buf);
      return NextResponse.json({
        ok: true,
        tipo: 'video',
        url: `/hackaton/api/media/${finalName}`,
        peso_original_kb: origKB,
        peso_optimizado_kb: origKB,
        ahorro_pct: 0,
        formato: mime,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'Tipo de archivo no permitido (solo image/* o video/*)' },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
