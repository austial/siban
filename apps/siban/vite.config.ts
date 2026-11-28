import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error - plugin ships no types
import Obfuscator from 'rollup-plugin-obfuscator';

// Strong obfuscation is applied to OUR application code only (src/**).
// Vendor libraries (three, react, leaflet) are left minified-but-readable so the
// 3D scene stays fast — obfuscating them would bloat the bundle and slow runtime.
// NOTE: client-side code can never be made truly unrecoverable; this raises the
// bar substantially (control-flow flattening, string encryption, anti-debug).
const obfuscatorOptions = {
  compact: true,
  simplify: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.6,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.3,
  numbersToExpressions: true,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.8,
  stringArrayCallsTransform: true,
  splitStrings: true,
  splitStringsChunkLength: 10,
  transformObjectKeys: true,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  selfDefending: false,
  disableConsoleOutput: true,
  // Anti-debugger trap left off: it can periodically jank the page for real
  // visitors and adds little over the encryption + flattening above. Flip
  // `debugProtection` back on here if you want the extra anti-devtools layer.
  debugProtection: false,
  unicodeEscapeSequence: false,
};

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    ...(command === 'build'
      ? [
          {
            ...Obfuscator({
              include: ['**/src/**/*.{ts,tsx,js,jsx}'], // app + workspace package sources
              exclude: ['**/node_modules/**'],
              options: obfuscatorOptions,
            }),
            enforce: 'post' as const,
            apply: 'build' as const,
          },
        ]
      : []),
  ],
  build: {
    sourcemap: false,
    minify: 'oxc',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three')) return 'three';
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('node_modules/leaflet')) return 'leaflet';
          return undefined;
        },
      },
    },
  },
  // workspace packages are consumed from their TypeScript source (exports "source"),
  // so dev has HMR across packages and the obfuscator below covers them too
  resolve: { conditions: ['source', 'module', 'browser', 'development|production'] },
  server: { port: 5178, strictPort: true },
}));
