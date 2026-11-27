import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const city = body.city || (body.lat && body.lon ? `${body.lat},${body.lon}` : 'Barranquilla,CO');
    const key = process.env.VISUAL_CROSSING_KEY || process.env.API_KEY || 'HR9CTUZ2FGYPAQ6CMQT3NUD9J';

    const url = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${encodeURIComponent(
      city
    )}?unitGroup=metric&key=${key}&contentType=json`;

    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        { message: { error: `Visual Crossing API error: ${response.status} ${errText}` } },
        { status: response.status }
      );
    }

    const weatherData = await response.json();
    return NextResponse.json({
      ok: true,
      city,
      message: weatherData,
      current: weatherData.currentConditions || null,
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Error en /api/clima:', errMsg);
    return NextResponse.json({ message: { error: errMsg } }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const lat = searchParams.get('lat');
    const lon = searchParams.get('lon');
    const city = searchParams.get('city') || (lat && lon ? `${lat},${lon}` : 'Barranquilla,CO');
    const key = process.env.VISUAL_CROSSING_KEY || process.env.API_KEY || 'HR9CTUZ2FGYPAQ6CMQT3NUD9J';

    const url = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${encodeURIComponent(
      city
    )}?unitGroup=metric&key=${key}&contentType=json`;

    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        { message: { error: `Visual Crossing API error: ${response.status} ${errText}` } },
        { status: response.status }
      );
    }

    const weatherData = await response.json();
    return NextResponse.json({
      ok: true,
      city,
      message: weatherData,
      current: weatherData.currentConditions || null,
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Error en /api/clima (GET):', errMsg);
    return NextResponse.json({ message: { error: errMsg } }, { status: 500 });
  }
}
