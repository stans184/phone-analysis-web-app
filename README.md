# iPhone 하드웨어 인스펙터

iPhone 의 `sysdiagnose_*.tar.gz` 아카이브나 Analytics 로그를 **브라우저 안에서만** 분석해,
부품 제조사(디스플레이·DRAM·NAND·배터리·카메라)와 배터리 상태를 한 화면에 보여 주는 오프라인 PWA 입니다.

- 파일은 어떤 서버로도 전송되지 않습니다. 외부 API·분석 도구·CDN(폰트·이미지·스크립트 포함)을 쓰지 않습니다.
- 한 번 열면 서비스 워커가 앱 전체(폰트·아이콘 포함)를 저장해 비행기 모드에서도 동작합니다.
- 200–600MB 아카이브도 Web Worker 에서 `DecompressionStream('gzip')` + 스트리밍 TAR 파서로 필요한 파일만 골라 읽고 나머지는 바로 버리므로, 아이폰 Safari 메모리 한도 안에서 분석할 수 있습니다.

## 사용법

1. 앱을 열고 다음 중 하나를 넣습니다.
   - `sysdiagnose_….tar.gz` 압축 파일 (끌어다 놓기 또는 **압축 파일 선택**)
   - 압축을 푼 폴더 (**폴더 선택** 또는 끌어다 놓기, 아이폰 제외)
   - 개별 파일: `IODeviceTree.txt`, `IOService.txt`, `Analytics-*.ips.ca.synced` 등
2. **데모로 둘러보기**를 누르면 가상의 iPhone 16 Pro Max 로그로 결과 화면을 미리 볼 수 있습니다.
3. 결과 화면 위쪽의 **시리얼 가림** 스위치로 모든 시리얼을 한 번에 가리거나 보이게 합니다(기본값: 가림).
   **요약 복사**는 스위치 상태와 상관없이 항상 가린 상태로 복사합니다.

### 로그 추출 방법 (앱 안의 ? 버튼에도 있음)

- **sysdiagnose**: 볼륨 올리기 + 볼륨 내리기 + 측면 버튼을 동시에 1~1.5초 눌렀다 뗍니다. 5~10분 뒤
  설정 › 개인정보 보호 및 보안 › 분석 및 향상 › 분석 데이터 에서 `sysdiagnose_….tar.gz` 를 찾아 공유합니다.
- **Analytics (배터리만)**: 같은 목록의 `Analytics-YYYY-MM-DD-….ips.ca.synced` 를 공유합니다.

## 판별 근거와 한계

| 항목 | 읽는 곳 | 신뢰도 표시 |
|---|---|---|
| 디스플레이 | IODeviceTree `raw-panel-serial-number` 앞 3자리 (Samsung G9N·G9Q·G9P·G9L / LG Display GVC·GH3·GH5·GVE / BOE J5V·B02·B03) | 추정 |
| DRAM | IODeviceTree `chosen` 의 `dram-vendor`(이름) 또는 `dram-vendor-id`(JEDEC), 용량·규격 | 확인됨 / 계산값 |
| NAND | IOService 의 `Controller/Device Characteristics` › `vendor-name`, 모델·용량·셀 방식 | 확인됨 |
| 배터리 | IOService `AppleSmartBattery`(최신 iOS 는 `BatteryData` 안), Analytics `last_value_*`, BatteryHealth 로그·plist | 확인됨 / 계산값 |
| 배터리 제조사 | `Manufacturer` 코드 우선, 없으면 시리얼 앞 3자리 (F5D Desay · F8Y Sunwoda · FG9 Simplo, 수리 커뮤니티 보고) | 추정 |
| 카메라 | IOService `*CameraModuleSerialNumString` | 시리얼만 표시, 제조사는 **미확인** |

- 건강도 = `NominalChargeCapacity ÷ DesignCapacity × 100` (계산값). iOS 설정 앱의 '최대 용량'과 다를 수 있어 둘 다 보여 줍니다.
- **추정** 표시는 공개 코드표 기반이며 Apple 의 공식 정보가 아닙니다. 매핑은 `src/data/partMappings.ts` 한 곳에 모여 있습니다.
- 카메라 모듈 시리얼 접두 코드와 제조사(소니·LG이노텍 등)의 대응표는 공개 검증된 자료를 찾지 못해 추측하지 않습니다.
- iOS 26 이후 일부 sysdiagnose 에는 패널 시리얼이 남지 않아 디스플레이 제조사를 판별할 수 없습니다(화면에 경고 표시).
- 실제 기기마다 키 이름이 다를 수 있습니다. 결과가 이상하면 각 카드의 **근거 원문 보기**에서 원래 줄을 확인하세요.

## 개발

Node 24 이상이 필요합니다(`.nvmrc`). 스크립트는 Node 의 TypeScript 실행 기능으로 바로 돌아갑니다.

```powershell
npm ci                 # package-lock.json 그대로 설치
npm run dev            # 개발 서버 (CSP 없음, HMR)
npm test               # Vitest 단위 테스트 (파서·TAR 스트림·마스킹·아이콘·lockfile 등)
npm run build          # 타입 검사 + 프로덕션 빌드 (CSP 메타 주입)
npm run verify:dist    # dist 검증: CSP 위치·값, 인라인 스크립트, base 경로, 외부 URL, 사전 캐시
npm run preview        # 빌드 결과 미리 보기
npm run icons          # public/ 아이콘 PNG·favicon.svg 다시 그리기 (의존성 없음)
npm run fixture:large  # 약 300MB 합성 sysdiagnose 를 OS 임시 폴더에 생성 (`-- 600` 으로 크기 지정)
```

개발 서버에서 `/dev/logos.html` 을 열면 제조사 로고를 라이트·다크로 한꺼번에 볼 수 있습니다(빌드에는 포함되지 않음).

### 하위 경로로 빌드하기 (PowerShell)

GitHub Pages 프로젝트 사이트는 `https://<사용자>.github.io/<저장소명>/` 아래에서 열리므로 base 경로가 필요합니다.
`VAR=value cmd` 같은 Unix 문법 대신 PowerShell 에서는 이렇게 합니다.

```powershell
$env:VITE_BASE_PATH = '/저장소명/'
npm run build
npm run verify:dist
Remove-Item Env:VITE_BASE_PATH   # 다시 루트(/)로 빌드하려면
```

`VITE_BASE_PATH` 는 `vite.config.ts` 의 `base` 와 매니페스트의 `id`·`start_url`·`scope` 에 함께 쓰입니다.

## GitHub Pages 배포

1. 저장소에 푸시합니다(`main` 브랜치).
2. 저장소 **Settings › Pages › Build and deployment › Source** 를 **GitHub Actions** 로 바꿉니다.
3. `.github/workflows/deploy.yml` 이 `npm ci → npm test → npm run build → npm run verify:dist` 후 배포합니다.
   빌드 때 `VITE_BASE_PATH` 는 `/<저장소명>/` 으로 자동 설정됩니다.

> `<사용자>.github.io` 라는 이름의 사용자 사이트 저장소는 루트(`/`)에서 서빙되므로 워크플로우의
> `VITE_BASE_PATH` 를 `/` 로 바꿔야 합니다(현재 자동 처리하지 않음).

## 보안·개인정보 설계

- **CSP** (프로덕션 빌드에서만 `transformIndexHtml` 훅으로 `<head>` 맨 앞에 주입):
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self' blob:; connect-src 'self';`
  - 분석 워커는 메인 번들에 인라인된 blob 워커라 문서의 CSP 를 그대로 물려받습니다.
  - 서비스 워커 등록 코드도 인라인 스크립트가 아니라 번들에 포함합니다.
- **라우터 없음**: URL 이 바뀌지 않는 단일 화면이라 파일명·시리얼이 주소창이나 기록에 남지 않습니다.
- **마스킹**: 앞 3자리(제조사 판별 코드)와 뒤 2자리만 남기며, 근거 원문 속 hex 로 인코딩된 시리얼도 가립니다.
- 원본 파일 내용은 워커 밖으로 나가지 않고, 메인 스레드에는 진행률과 최종 보고서만 전달됩니다.

## 폴더 구조

```
src/
  archive/      스트리밍 TAR 파서, gzip 해제, 줄 단위·버퍼 싱크
  parsers/      순수 함수 파서 (ioreg, Analytics, plist, sysctl, disks) 와 항목별 추출기, 보고서 조립
  data/         제조사 목록, 기기 모델명, 부품 코드 매핑(partMappings.ts)
  worker/       분석 Web Worker 와 파이프라인
  components/   화면 (VendorLogo, 벤토 대시보드 카드, 입력·진행 화면, 안내 모달)
  fixtures/     데모·테스트용 가상 sysdiagnose 파일 (시리얼은 모두 지어낸 값)
scripts/        아이콘 생성, dist 검증, 대용량 합성 아카이브 생성, CSP 값
tests/          lockfile·아이콘 검사
```

## 라이선스 참고

- 글꼴: Bricolage Grotesque, Martian Mono (SIL Open Font License 1.1, npm `@fontsource-variable/*` 로 로컬 번들).
- 제조사 표시는 공식 로고를 복제하지 않은 단순화한 워드마크이며, 각 상표는 해당 회사의 소유입니다.
