import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/hackaton',
    },
    sitemap: 'https://gemini50.com/hackaton/sitemap.xml',
  };
}
