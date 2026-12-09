import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// PWA·CSP 플러그인 없이 테스트만 돌리는 설정. 파서 테스트는 node 환경에서 실행한다
// (Node 24 에는 DecompressionStream / Blob / File 이 내장되어 있다).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
  },
});
