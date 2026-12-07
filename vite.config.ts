import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Google Tag Manager. Its container ID is read from VITE_GTM_ID, so this
 * open-source repo doesn't hard-code it. When VITE_GTM_ID isn't set (forks,
 * local dev) no tag is added. It's only injected into production builds.
 */
function googleTagManager(id: string | undefined): Plugin | null {
  if (!id) return null;
  if (!/^GTM-[A-Z0-9]+$/.test(id)) throw new Error(`VITE_GTM_ID should look like GTM-XXXXXXX, got "${id}"`);
  return {
    name: 'google-tag-manager',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: { async: true, src: `https://www.googletagmanager.com/gtm.js?id=${id}` },
        injectTo: 'head',
      },
      {
        tag: 'script',
        children: "window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('js', new Date());",
        injectTo: 'head',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // .env files plus the real environment (GitHub Actions passes it in from a repo variable)
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: './',
    plugins: [googleTagManager(env.VITE_GTM_ID?.trim())],
    build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
    test: { environment: 'node', include: ['tests/**/*.test.ts'] },
  } as any;
});
