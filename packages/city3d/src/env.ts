// True in a Vite dev server (import.meta.env.DEV), false in production builds and outside Vite.
// DEV-only hooks (window.__interior, __check3dTargets) hang off this.
export const DEV: boolean = !!(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV;
