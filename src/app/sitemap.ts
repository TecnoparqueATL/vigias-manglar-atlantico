import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: 'https://gemini50.com/hackaton', lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: 'https://gemini50.com/hackaton/reporte', lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: 'https://gemini50.com/hackaton/mapa', lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: 'https://gemini50.com/hackaton/cra', lastModified: now, changeFrequency: 'hourly', priority: 0.8 },
  ];
}
