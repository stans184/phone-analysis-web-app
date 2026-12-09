import { formatCapacityGB, memoryTierGB, storageTierGB } from '../parsers/common/units';
import type { Confidence, Field } from '../parsers/common/types';

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  confirmed: '확인됨',
  derived: '계산값',
  estimated: '추정',
};

const numberFormat = new Intl.NumberFormat('ko-KR');

export function formatNumber(n: number): string {
  return numberFormat.format(n);
}

export function formatMah(n: number | undefined): string | null {
  return n === undefined ? null : `${formatNumber(Math.round(n))}mAh`;
}

export function formatStorage(bytes: number | undefined): string | null {
  if (bytes === undefined) return null;
  const tier = storageTierGB(bytes);
  return tier ? formatCapacityGB(tier) : `${(bytes / 1e9).toFixed(1)}GB`;
}

export function formatMemory(bytes: number | undefined): string | null {
  if (bytes === undefined) return null;
  const tier = memoryTierGB(bytes);
  return tier ? `${tier}GB` : `${(bytes / 1024 ** 3).toFixed(1)}GB`;
}

export function formatPercent(n: number | undefined): string | null {
  return n === undefined ? null : `${n % 1 === 0 ? n : n.toFixed(1)}%`;
}

export function fieldValue<T>(f: Field<T> | undefined): T | undefined {
  return f?.value;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)}GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)}MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(0)}KB`;
  return `${bytes}B`;
}
