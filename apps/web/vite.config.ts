import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Inlines the small built CSS bundle directly into index.html during production
 * builds to eliminate a render-blocking CSS round-trip on mobile 4G networks.
 */
function inlineBuiltCssPlugin(): Plugin {
  return {
    name: 'inline-built-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset' || typeof htmlAsset.source !== 'string') {
        return;
      }

      let html = htmlAsset.source;
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && chunk.type === 'asset' && typeof chunk.source === 'string') {
          const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkPattern = new RegExp(
            `<link\\s+rel="stylesheet"[^>]*href="/?${escaped}"[^>]*>`,
            'i',
          );
          if (linkPattern.test(html)) {
            html = html.replace(linkPattern, `<style>${chunk.source}</style>`);
            delete bundle[fileName];
          }
        }
      }

      htmlAsset.source = html;
    },
  };
}

export default defineConfig({
  plugins: [react(), inlineBuiltCssPlugin()],
  build: {
    sourcemap: true,
  },
  server: {
    port: 5173,
  },
});
