# Design

## Context

- `extension/jira.js`에 형식 관련 코드(`report`, `adf`)와 Jira 통신 코드가 섞여 있다.
- `extension/report.js`에는 다음이 흩어져 있다.
  - 제목 규칙: `quickTitle`. 빠른 리포트만 180자로 자동 제목을 만든다.
  - Markdown 생성: export 핸들러 안에서 직접 만든다.
  - 파일 이름: `refreshClip`, `attach`.
- 모바일은 곧 Flutter(Dart)로 다시 만든다(`flutter-mobile-app`). 따라서 형식 로직이 JS와 Dart 두 언어로 따로 존재하게 된다. 이 둘이 같은 결과를 내도록 보장하는 장치가 필요하다(spec: 플랫폼 간 같은 결과).
- 빌드 도구가 없는 확장이고 테스트는 `node --test`다.

## Goals / Non-Goals

**Goals:**
- 형식 로직을 DOM·네트워크와 상관없는 순수 함수 모듈 하나로 모은다.
- 언어에 묶이지 않는 공용 예제 파일로 JS와 Dart 구현을 같은 기준에서 검증한다.

**Non-Goals:**
- 공통 코드를 공유하는 방식(JS를 Dart에서 실행하거나 코드 생성)은 쓰지 않는다.
- 리포트 화면 전체 디자인 개편은 이번 범위가 아니다(`ui-refresh`).

## Decisions

### 1. 새 모듈 `extension/report-format.js` (순수 함수)
```
buildReport(input, opts) → { title, sections:[[name, body]], footer }
  input: { title, steps, actual, expected, error, element, page, network, environment }
  opts:  { platform: '웹' | 'Android' | 'iOS' }
toAdf(report)        → ADF doc
toMarkdown(report)   → string
attachmentName(index, mimeType) → 'bugclip-<n>.<ext>'
validate(input)      → null | '실제 결과를 적어 주세요.'
describeEnvironment({ appVersion, browser, os, screen }) → string
```
- `jira.js`는 `toAdf` 결과를 받아 보내기만 한다. `create`는 `{title, description}`을 받는다. `attach(key, blob, name)`은 파일 이름을 인자로 받는다.
- 다른 안으로, `jira.js` 안에 그대로 두고 정리만 하는 방법도 있었다. 그러면 Dart로 옮길 때 형식과 통신의 경계가 흐려지므로 모듈을 분리한다.

### 2. 공용 예제 `fixtures/report-format/*.json`
- 파일 하나에 `{ name, platform, input, expected: { title, sections, adf, markdown } }`를 담는다.
- 담을 경우:
  - 제목 자동, 150자 자르기, 첫 줄이 빈 경우;
  - 섹션 순서, 공백뿐인 섹션 제외;
  - 마크업처럼 보이는 입력;
  - 여러 줄과 빈 줄;
  - 테스트 환경 포함과 미포함;
  - 페이지 출처 축소(경로·쿼리 제거).
- 첨부 이름은 `fixtures/report-format/attachment-names.json`에 `[index, mime, expected]` 목록으로 둔다.
- Node 테스트가 모든 예제를 돌리고, 나중에 Flutter 테스트도 같은 폴더를 읽는다.
- 예제 파일은 사람이 쓰고 리뷰하는 기준이다. 구현 결과를 그대로 덮어쓰는 "스냅샷 갱신" 방식은 쓰지 않는다.

### 3. 정규화 규칙(구현이 같아지도록 명시)
- 줄바꿈은 `\r\n`과 `\r`을 `\n`으로 바꾼다.
- 섹션 내용은 앞뒤 공백을 제거(trim)한다.
- ADF에서 빈 줄은 내용이 없는 문단(`content: []`)이 된다.
- 제목은 실제 결과에서 trim 후 처음으로 비어 있지 않은 줄을 쓴다.
- 150자 자르기는 UTF-16 코드 단위가 아니라 **유니코드 코드 포인트** 기준이다. JS에서는 `Array.from`, Dart에서는 `runes`를 쓴다. 이모지가 반으로 잘리지 않게 하기 위해서다.
- footer는 ADF 마지막 문단 `BugClip · <platform>`이다. Markdown에는 넣지 않는다. Markdown은 사람이 직접 붙여 넣는 용도라 출처 표시가 필요 없다.

### 4. 테스트 환경(웹)
- 브라우저와 OS:
  - `navigator.userAgentData`가 있으면 brand와 major 버전, platform을 쓴다.
  - 없으면 UA 문자열에서 `Chrome/<major>`만 뽑는다.
- 화면 해상도는 `screen.width×screen.height`다. 제보한 탭의 창 크기를 리포트 탭에서는 알 수 없으므로 해상도를 쓴다.
- 앱 버전은 `chrome.runtime.getManifest().version`이다.
- 값을 화면에 그대로 보여 주고 체크 하나로 넣거나 뺀다.

### 5. 미리보기
- `buildReport`의 결과 하나에서 미리보기와 실제 전송 데이터를 모두 만든다. 둘이 어긋날 수 없게 하기 위해서다.
- 입력 이벤트마다 다시 그린다. 미리보기는 `textContent`만 써서 그리고 innerHTML은 쓰지 않는다.

### 6. 버전
- 확장 버전을 0.3.0에서 0.4.0으로 올린다. 형식 변경은 Jira에서 눈에 보이는 변화이기 때문이다.

## Risks / Trade-offs

- [제목 필수가 사라져 의미 없는 제목이 늘 수 있음] → 미리보기에서 자동 제목이 보이니 사용자가 고칠 수 있다. 제목 입력란 placeholder로 "비우면 실제 결과 첫 줄"을 안내한다.
- [실제 결과 필수로 바뀌어 오류 메모만 쓰던 흐름이 막힘] → 안내 문구로 실제 결과로 이동시킨다. 오류 메모는 보조 정보로 남긴다.
- [JS와 Dart 구현이 미묘하게 달라짐(공백, 코드 포인트)] → 정규화 규칙을 이 문서에 명시하고, 공용 예제에 경계 사례를 넣는다.
- [`userAgentData`가 없는 환경] → UA 문자열로 대체하고, 그래도 실패하면 "브라우저 정보 없음"을 쓴다.

## Migration Plan

- 저장된 초안(sessionStorage의 draft)은 필드 이름이 같아서 그대로 읽힌다.
- 예전 티켓은 건드리지 않는다.
- 되돌릴 때는 확장 이전 버전을 다시 설치하면 된다. 데이터 마이그레이션은 없다.
