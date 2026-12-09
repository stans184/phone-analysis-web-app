/** 용량 수치를 제품 표기(256GB, 8GB 등)로 맞추는 순수 함수 */

const STORAGE_TIERS_GB = [16, 32, 64, 128, 256, 512, 1024, 2048];
const MEMORY_TIERS_GB = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];

function nearestTier(value: number, tiers: number[]): number | null {
  if (!(value > 0)) return null;
  let best: number | null = null;
  let bestDistance = Infinity;
  for (const t of tiers) {
    const d = Math.abs(Math.log(value / t));
    if (d < bestDistance) {
      best = t;
      bestDistance = d;
    }
  }
  // 1.5배 이상 차이 나면 제품 등급으로 보지 않는다.
  return bestDistance < Math.log(1.5) ? best : null;
}

/** 저장 장치 바이트 → 제품 표기 GB (제조사는 10진 GB 를 쓴다) */
export function storageTierGB(bytes: number): number | null {
  return nearestTier(bytes / 1e9, STORAGE_TIERS_GB);
}

/** DRAM 바이트 → 제품 표기 GB (2진 GiB 기준; hw.memsize 는 실제보다 조금 작게 나온다) */
export function memoryTierGB(bytes: number): number | null {
  return nearestTier(bytes / 1024 ** 3, MEMORY_TIERS_GB);
}

export function formatCapacityGB(gb: number): string {
  return gb >= 1024 ? `${gb / 1024}TB` : `${gb}GB`;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
