// What the built app may load. GitHub Pages cannot send headers, so the policy is a <meta> tag.
// Everything runs from the app's own files. The two exceptions are media a reader chooses to open.
const policy = {
  'default-src': "'self'",
  // Vite inlines small images as data: URLs.
  'img-src': "'self' data:",
  'media-src': "'self' https: http:",
  'frame-src': 'https://www.youtube-nocookie.com',
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'none'",
};

export const contentSecurityPolicy = Object.entries(policy).map(([name, value]) => `${name} ${value}`).join('; ');
