/**
 * 모델 식별자 → 제품명. 표에 없는 식별자는 화면에 원문 그대로 표시한다.
 * (부품 코드표는 partMappings.ts, 모델명 표는 이 파일)
 */
export const IPHONE_MODELS: Record<string, string> = {
  'iPhone10,1': 'iPhone 8',
  'iPhone10,4': 'iPhone 8',
  'iPhone10,2': 'iPhone 8 Plus',
  'iPhone10,5': 'iPhone 8 Plus',
  'iPhone10,3': 'iPhone X',
  'iPhone10,6': 'iPhone X',
  'iPhone11,2': 'iPhone XS',
  'iPhone11,4': 'iPhone XS Max',
  'iPhone11,6': 'iPhone XS Max',
  'iPhone11,8': 'iPhone XR',
  'iPhone12,1': 'iPhone 11',
  'iPhone12,3': 'iPhone 11 Pro',
  'iPhone12,5': 'iPhone 11 Pro Max',
  'iPhone12,8': 'iPhone SE (2세대)',
  'iPhone13,1': 'iPhone 12 mini',
  'iPhone13,2': 'iPhone 12',
  'iPhone13,3': 'iPhone 12 Pro',
  'iPhone13,4': 'iPhone 12 Pro Max',
  'iPhone14,4': 'iPhone 13 mini',
  'iPhone14,5': 'iPhone 13',
  'iPhone14,2': 'iPhone 13 Pro',
  'iPhone14,3': 'iPhone 13 Pro Max',
  'iPhone14,6': 'iPhone SE (3세대)',
  'iPhone14,7': 'iPhone 14',
  'iPhone14,8': 'iPhone 14 Plus',
  'iPhone15,2': 'iPhone 14 Pro',
  'iPhone15,3': 'iPhone 14 Pro Max',
  'iPhone15,4': 'iPhone 15',
  'iPhone15,5': 'iPhone 15 Plus',
  'iPhone16,1': 'iPhone 15 Pro',
  'iPhone16,2': 'iPhone 15 Pro Max',
  'iPhone17,3': 'iPhone 16',
  'iPhone17,4': 'iPhone 16 Plus',
  'iPhone17,1': 'iPhone 16 Pro',
  'iPhone17,2': 'iPhone 16 Pro Max',
  'iPhone17,5': 'iPhone 16e',
  'iPhone18,1': 'iPhone 17 Pro',
  'iPhone18,2': 'iPhone 17 Pro Max',
  'iPhone18,3': 'iPhone 17',
  'iPhone18,4': 'iPhone Air',
  'iPhone18,5': 'iPhone 17e',
  // 2026년 모델: 요청 명세 + EveryMac·Apple Wiki 보고 기준 (Apple 공식 식별자 표는 미공개)
  'iPhone19,1': 'iPhone 18',
  'iPhone19,2': 'iPhone 18 Pro',
  'iPhone19,3': 'iPhone 18 Pro Max',
  'iPhone19,7': 'iPhone 18 Pro Max',
  'iPhone19,4': 'iPhone Duo',
};

export const MODEL_IDENTIFIER = /^(iPhone|iPad|iPod)\d+,\d+$/;

export function marketingNameFor(identifier: string): string | null {
  return IPHONE_MODELS[identifier] ?? null;
}

/** 화면·배터리가 둘인 모델 — 로그에서 하나만 찾으면 안내 문구를 띄운다. */
export interface DualParts {
  displays: number;
  batteries: number;
}

const SINGLE: DualParts = { displays: 1, batteries: 1 };

export const IPHONE_DUAL_PARTS: Record<string, DualParts> = {
  'iPhone19,4': { displays: 2, batteries: 2 }, // iPhone Duo (명세: 듀얼 디스플레이·배터리)
};

export function iphoneExpectedParts(identifier: string | undefined): DualParts {
  return (identifier && IPHONE_DUAL_PARTS[identifier]) || SINGLE;
}

/* ---------------- Galaxy ---------------- */

export interface GalaxyModel {
  name: string;
  /** fold: 안쪽 메인 + 바깥 커버 / flip: 메인 + 커버 */
  form: 'bar' | 'fold' | 'flip';
  /** 출처 메모 (출시 전 보도 기준 등) */
  note?: string;
}

/**
 * Galaxy 모델 코드(SM-XNNN, 지역 접미사 제외) → 제품명.
 * 2026 모델은 요청 명세 표를 따른다. 출시 전 보도에서는 SM-F971 이 Flip8 FE 또는 다른 Fold 계열로
 * 엇갈렸으므로 화면에서 '모델명 표' 근거로만 표시한다.
 */
export const GALAXY_MODELS: Record<string, GalaxyModel> = {
  'SM-S921': { name: 'Galaxy S24', form: 'bar' },
  'SM-S926': { name: 'Galaxy S24+', form: 'bar' },
  'SM-S928': { name: 'Galaxy S24 Ultra', form: 'bar' },
  'SM-S721': { name: 'Galaxy S24 FE', form: 'bar' },
  'SM-S931': { name: 'Galaxy S25', form: 'bar' },
  'SM-S936': { name: 'Galaxy S25+', form: 'bar' },
  'SM-S938': { name: 'Galaxy S25 Ultra', form: 'bar' },
  'SM-S937': { name: 'Galaxy S25 Edge', form: 'bar' },
  'SM-S942': { name: 'Galaxy S26', form: 'bar' },
  'SM-S947': { name: 'Galaxy S26+', form: 'bar' },
  'SM-S948': { name: 'Galaxy S26 Ultra', form: 'bar' },
  'SM-F956': { name: 'Galaxy Z Fold6', form: 'fold' },
  'SM-F741': { name: 'Galaxy Z Flip6', form: 'flip' },
  'SM-F966': { name: 'Galaxy Z Fold7', form: 'fold' },
  'SM-F766': { name: 'Galaxy Z Flip7', form: 'flip' },
  'SM-F761': { name: 'Galaxy Z Flip7 FE', form: 'flip' },
  'SM-F971': { name: 'Galaxy Z Fold8', form: 'fold', note: '요청 명세 표 기준 (출시 전 보도와 다를 수 있음)' },
  'SM-F976': { name: 'Galaxy Z Fold8 Ultra', form: 'fold', note: '요청 명세 표 기준 (출시 전 보도와 다를 수 있음)' },
  'SM-F776': { name: 'Galaxy Z Flip8', form: 'flip', note: '요청 명세 표 기준' },
};

/** 'SM-S948N', 'SM-F976U1', 'sm-s948b/ds' → 'SM-S948' (지역·통신사 접미사 제거) */
export function galaxyModelKey(code: string): string | null {
  const m = /^SM-([A-Z])(\d{3})/i.exec(code.trim());
  return m ? `SM-${m[1].toUpperCase()}${m[2]}` : null;
}

export function galaxyModelFor(code: string): (GalaxyModel & { key: string }) | null {
  const key = galaxyModelKey(code);
  const model = key ? GALAXY_MODELS[key] : undefined;
  return key && model ? { ...model, key } : null;
}

export function galaxyExpectedParts(code: string | undefined): DualParts {
  const model = code ? galaxyModelFor(code) : null;
  return model && model.form !== 'bar' ? { displays: 2, batteries: 1 } : SINGLE;
}
