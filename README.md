# 폰 하드웨어 인스펙터

iPhone 의 `sysdiagnose_*.tar.gz`·Analytics 로그, Galaxy 의 `bugreport-*.zip`·`dumpState_*.log` 를 **브라우저 안에서만** 분석해,
부품 제조사(디스플레이·DRAM·스토리지·배터리·카메라)와 실제 배터리 수명을 한 화면에 보여 주는 오프라인 PWA 입니다.

- 파일은 어떤 서버로도 전송되지 않습니다. 외부 API·분석 도구·CDN(폰트·이미지·스크립트 포함)을 쓰지 않습니다.
- 한 번 열면 서비스 워커가 앱 전체(폰트·아이콘 포함)를 저장해 비행기 모드에서도 동작합니다.
- 큰 파일도 Web Worker 에서 스트리밍으로 필요한 부분만 읽습니다.
  - iPhone: `DecompressionStream('gzip')` + 스트리밍 TAR 파서로 필요한 파일만 골라 읽고 나머지는 버립니다.
  - Galaxy: ZIP 끝의 중앙 디렉터리만 읽어 본문(`main_entry.txt` 가 가리키는 bugreport 텍스트)과 `dumpstate_board.txt` 만
    `Blob.slice` + `DecompressionStream('deflate-raw')` 로 풉니다. 수백 MB 의 다른 로그 묶음은 한 바이트도 읽지 않습니다.
    본문도 줄 단위로 훑으며 하드웨어 관련 줄만 남기고 나머지(계정·앱 목록·알림 등)는 바로 버립니다.

## 사용법

1. 첫 화면에서 **iPhone (iOS)** 또는 **Galaxy (Android)** 를 고릅니다(안드로이드 브라우저는 Galaxy 가 기본).
   고른 쪽에 맞춰 안내 문구·권장 형식·데모·추출 가이드가 바뀝니다.
2. 파일을 넣습니다. **어느 쪽을 골랐든 파일 형식으로 자동 판별**합니다(gzip/tar → iPhone, ZIP → Galaxy,
   `dumpstate` 머리말이 있는 텍스트 → Galaxy). 고른 것과 다르면 자동으로 바꾸고 알려 줍니다.
   - iPhone: `sysdiagnose_….tar.gz`, 압축을 푼 폴더, `IODeviceTree.txt` · `IOService.txt` · `Analytics-*.ips.ca.synced`
   - Galaxy: `bugreport-….zip`, `dumpState_….log`, `dumpstate-….txt` / `bugreport-….txt` (+ 선택 `dumpstate_board.txt`)
3. **데모 보기**는 가상의 iPhone 16 Pro Max / Galaxy Z Fold8 Ultra 로그로 결과 화면을 보여 줍니다.

### 결과 화면 (한 화면 요약)

- 결과는 스크롤 없이 `100dvh` 한 화면에 들어갑니다. 위쪽 44–52px 머리글(기기명·OS·[가림][복사][새 분석][정보])과
  부품 타일 5개(배터리·디스플레이·메모리·스토리지·카메라)로 이뤄지며, 타일마다 제조사 로고·핵심값 한 줄·상태 배지가 있습니다.
  화면이 둘인 폴더블·듀얼 부품은 대표값에 `×2` 배지가 붙습니다.
- 타일을 누르면 상세(사양·계산식·부품별 내역·시리얼·근거 원문)가 열립니다.
  - 폭 600px 미만(바형 폰·접힌 폴더블): 바텀시트 — 닫기 버튼·배경 탭·Esc 로 닫힘
  - 폭 600px 이상(펼친 폴더블·태블릿·PC): 왼쪽 요약 + 오른쪽 상세(48/52, 900px 이상 40/60)
- 회전·접기/펼치기로 화면 모드가 바뀌어도 보던 상세와 시리얼 가림 상태가 그대로 이어집니다.
- **가림** 스위치로 모든 시리얼을 한 번에 가리거나 보이게 합니다(기본값: 가림). **복사**는 스위치와 상관없이 항상 가린 상태로
  복사합니다. IMEI 처럼 보이는 15자리 숫자도 항상 가립니다. 결과는 메모리에만 있고 저장소에 남기지 않습니다.

| 구간 | 대표 화면(CSS px) | 동작 |
|---|---|---|
| T1 폭 350–395 | 360×780 · 360×840 · 390–393×844–852 | 2열 컴팩트 타일, 행이 화면 높이를 나눠 채움 |
| T2 폭 396–455, 높이 ≥750 | 402×874 · 412×891 · 420×912 · 430×932 · 440×956 | 같은 구조, 타일 크기(`@container`)에 맞춰 글자·로고가 커지고 배터리 핵심 수치 줄 표시 |
| T3 폭 400–520, 높이 <720 | 416×657 · 466×678 | `@media (max-height:720px)` 와 컨테이너 쿼리로 머리글·간격·보조 줄 압축 |
| T4 폭 ≥600 | 645×715 · 816×616 · 890×626 | 마스터-디테일 분할 + 낮은 화면은 세로 압축 |

높이 480px 미만(가로로 눕힌 폰 등)에서는 한 화면을 포기하고 스크롤로 대체합니다. 모든 가장자리에 `env(safe-area-inset-*)` 를 적용합니다.

### 로그 추출 방법 (앱 안의 ? 버튼에도 있음)

- **iPhone sysdiagnose**: 볼륨 올리기 + 볼륨 내리기 + 측면 버튼을 동시에 1~1.5초 눌렀다 뗍니다. 5~10분 뒤
  설정 › 개인정보 보호 및 보안 › 분석 및 향상 › 분석 데이터 에서 `sysdiagnose_….tar.gz` 를 찾아 공유합니다.
- **iPhone Analytics (배터리만)**: 같은 목록의 `Analytics-YYYY-MM-DD-….ips.ca.synced` 를 공유합니다.
- **Galaxy ① 버그 신고 (권장)**: 설정 › 휴대전화 정보 › 소프트웨어 정보 › 빌드번호 7번 → 설정 › 개발자 옵션 › 버그 신고 ›
  **전체 보고서**. 완료 알림에서 공유 › 내 파일에 저장한 `bugreport-….zip` 을 그대로 넣습니다.
- **Galaxy ② `*#9900#` SysDump**: 전화 앱 키패드에 `*#9900#` → Run dumpstate/logcat → Copy to sdcard →
  내 파일 › log 폴더의 `dumpState_….log`. **보안 위험 자동 차단**(Auto Blocker)이 켜져 있으면 서비스 코드가 막힐 수 있으니
  잠시 끄고, 끝나면 다시 켭니다.

## 판별 근거와 한계

### iPhone

| 항목 | 읽는 곳 | 신뢰도 표시 |
|---|---|---|
| 디스플레이 | IODeviceTree `raw-panel-serial-number` 앞 3자리 (Samsung G9N·G9Q·G9P·G9L / LG Display GVC·GH3·GH5·GVE / BOE J5V·B02·B03) | 추정 |
| DRAM | IODeviceTree `chosen` 의 `dram-vendor`(이름) 또는 `dram-vendor-id`(JEDEC), 용량·규격 | 확인됨 / 계산값 |
| NAND | IOService 의 `Controller/Device Characteristics` › `vendor-name`, 모델·용량·셀 방식 | 확인됨 |
| 배터리 | IOService `AppleSmartBattery`(최신 iOS 는 `BatteryData` 안), Analytics `last_value_*`, BatteryHealth 로그·plist | 확인됨 / 계산값 |
| 배터리 제조사 | `Manufacturer` 코드 우선, 없으면 시리얼 앞 3자리 (F5D Desay · F8Y Sunwoda · FG9 Simplo, 수리 커뮤니티 보고) | 추정 |
| 카메라 | IOService `*CameraModuleSerialNumString` | 시리얼만 표시, 제조사는 **미확인** |

- 건강도 = `NominalChargeCapacity ÷ DesignCapacity × 100` (계산값). iOS 설정 앱의 '최대 용량'과 다를 수 있어 둘 다 보여 줍니다.
- iOS 26 이후 일부 sysdiagnose 에는 패널 시리얼이 남지 않아 디스플레이 제조사를 판별할 수 없습니다(경고 표시).
- 화면·배터리가 둘인 모델(표의 `iPhone19,4`)은 서로 다른 ioreg 노드에서 나온 패널 시리얼·배터리를 따로 보여 주고,
  하나만 찾으면 경고합니다.

### Galaxy

| 항목 | 읽는 곳 | 신뢰도 표시 |
|---|---|---|
| 기기 | getprop `ro.product.model`·`ro.product.vendor.model`·`ro.build.version.*`·`ro.build.version.oneui`·PDA 빌드·보안 패치 | 확인됨 |
| AP | `ro.soc.model`·`ro.soc.manufacturer`, `ro.board.platform`·`ro.hardware.chipname` → 이름표(`src/data/socModels.ts`) | 계산값 |
| 배터리 수명 | dumpsys battery `mSavedBatteryAsoc` (없으면 Health HAL `batteryStateOfHealth`) | 확인됨 (의미는 커뮤니티 해석) |
| 충전 사이클 | Health HAL `batteryCycleCount`, 없으면 `mSavedBatteryUsage ÷ 100` | 확인됨 / **추정** |
| 최고 온도·날짜 | `mSavedBatteryMaxTemp`(0.1°C 단위면 ÷10), 첫 사용일·제조일 | 계산값 |
| 디스플레이 | dumpsys display(해상도·주사율), SurfaceFlinger `pnpId`, 패널 이름(`lcd_type`·`panel_name` 등 — `SDC_` → Samsung Display) | 추정 |
| DRAM | MemTotal → 용량 등급, DDR 제조사·규격 줄(JEDEC ID 또는 이름) | 계산값 / 확인됨 |
| UFS | 커널 로그 `scsi … Direct-Access <vendor> <model> <rev>`, 가장 큰 논리 유닛 크기, UFS 규격 | 확인됨 / 계산값 |
| 카메라 | dumpsys media.camera 의 방향·최대 픽셀 배열(논리·중복 ID 제외), 센서 이름 접두(S5K·IMX·OV·HI) | 계산값 / 추정 |

- `mSavedBatteryAsoc`·`mSavedBatteryUsage` 는 삼성 공식 문서가 없는 내부 값이라 커뮤니티 해석을 따르며, 화면에 그 사실을 함께 적습니다.
- `pnpId` 가 `QCM`·`GGL`·`MTK` 같은 드라이버 기본값이면 패널 제조사로 쓰지 않습니다.
- 폴드·플립은 화면 2개를 기대하며, 넓은 쪽을 메인(안쪽), `sub`/`cover` 표시가 있는 패널 이름을 커버로 봅니다.
- 모델 코드표: S24·S25·S26 시리즈, Z Fold6·7·8(·8 Ultra), Z Flip6·7·8. Fold8·Fold8 Ultra·Flip8 코드(SM-F971·F976·F776)는
  요청 명세 기준이며 출시 전 정보라 실제와 다를 수 있습니다. 표에 없는 코드는 원문 그대로 보여 줍니다.
- 패널·DDR 줄 형식은 기기·펌웨어마다 다릅니다. 데모 픽스처의 해당 줄은 공개 자료를 참고한 예시이며, 실제 로그로 검증되지 않은
  형식은 값을 찾지 못하면 비워 두고 경고합니다.

공통: **추정** 표시는 공개 코드표·부품 번호 규칙 기반이며 Apple·Samsung 의 공식 정보가 아닙니다. 매핑은
`src/data/partMappings.ts`·`deviceModels.ts`·`socModels.ts` 에 모여 있습니다. 결과가 이상하면 상세의 **근거 원문 보기**에서 원래 줄을 확인하세요.

## 개발

Node 24 이상이 필요합니다(`.nvmrc`). 스크립트는 Node 의 TypeScript 실행 기능으로 바로 돌아갑니다.

```powershell
npm ci                 # package-lock.json 그대로 설치
npm run dev            # 개발 서버 (CSP 없음, HMR)
npm test               # Vitest 단위 테스트 (iPhone·Galaxy 파서·TAR/ZIP 스트림·자동 판별·타일 모델·마스킹 등)
npm run build          # 타입 검사 + 프로덕션 빌드 (CSP 메타 주입)
npm run verify:dist    # dist 검증: CSP 위치·값, 인라인 스크립트, base 경로, 외부 URL, 사전 캐시
npm run preview        # 빌드 결과 미리 보기
npm run icons          # public/ 아이콘 PNG·favicon.svg 다시 그리기 (의존성 없음)
npm run fixture:large  # 약 300MB 합성 sysdiagnose 를 OS 임시 폴더에 생성 (`-- 600` 으로 크기 지정)
npm run fixture:galaxy # 약 300MB 합성 Galaxy bugreport ZIP 을 OS 임시 폴더에 생성 (`-- 600` 으로 크기 지정)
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
- **Galaxy 본문 최소 보관**: bugreport 줄 중 하드웨어 섹션의 필요한 줄만 근거로 남기고, 나머지는 읽는 즉시 버립니다.
- **마스킹**: 앞 3자리(제조사 판별 코드)와 뒤 2자리만 남기며, 근거 원문 속 hex 로 인코딩된 시리얼과 15자리 숫자(IMEI 형태)도 가립니다.
- 원본 파일 내용은 워커 밖으로 나가지 않고, 메인 스레드에는 진행률과 최종 보고서만 전달됩니다.

## 폴더 구조

```
src/
  archive/          스트리밍 TAR 파서, gzip 해제, ZIP 중앙 디렉터리·항목 선택 읽기, 줄 단위·버퍼 싱크
  parsers/common/   공통 스키마(HardwareReport v2)·Field·마스킹 대상 수집
  parsers/iphone/   ioreg·Analytics·plist·sysctl·disks 파서와 항목별 추출기, 보고서 조립
  parsers/galaxy/   bugreport 섹션 스캐너(하드웨어 줄만 보관)와 기기·배터리·디스플레이·부품 추출기, 보고서 조립
  data/             제조사 목록, 기기 모델명(iPhone·Galaxy), AP 이름표, 부품 코드 매핑
  worker/           분석 Web Worker 와 파이프라인 (iPhone 아카이브/파일, Galaxy ZIP/텍스트)
  lib/              파일 자동 판별, 타일 모델, 요약 텍스트, 마스킹
  components/       랜딩(플랫폼 선택·드롭존), 결과(머리글·타일·바텀시트·분할 상세), 상세 보기, 안내 모달, 로고
  fixtures/         데모·테스트용 가상 sysdiagnose·bugreport (모델 코드·시리얼은 모두 지어낸 값)
scripts/            아이콘 생성, dist 검증, 대용량 합성 아카이브(iPhone·Galaxy) 생성, CSP 값
tests/              lockfile·아이콘 검사
```

## 라이선스 참고

- 글꼴: Bricolage Grotesque, Martian Mono (SIL Open Font License 1.1, npm `@fontsource-variable/*` 로 로컬 번들).
- 제조사 표시는 공식 로고를 복제하지 않은 단순화한 워드마크이며, 각 상표는 해당 회사의 소유입니다.
