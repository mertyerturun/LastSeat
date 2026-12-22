import { copyFileSync, mkdirSync } from 'node:fs';
// Use the exact WASM modules shipped with the locked Spline runtime.
mkdirSync('public/spline', { recursive: true });
for (const module of ['bevel', 'process', 'boolean']) {
  copyFileSync(
    'node_modules/@splinetool/runtime/build/' + module + '.wasm',
    'public/spline/' + module + '.wasm',
  );
}
