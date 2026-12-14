# Proposal

## Why

같은 버그를 웹에서 올릴 때와 폰에서 올릴 때 Jira 티켓 모양이 다르다.
- 웹: 섹션 제목과 문단으로 본문을 만들고, 일반 리포트는 제목을 꼭 적어야 하며, 첨부 이름은 `bugclip.webm`이다.
- Android: "실제 결과: …"처럼 문단만 이어 붙이고, 제목은 실제 결과 첫 줄(150자)이며, 첨부는 원래 파일 이름 그대로다.

담당 개발자가 티켓을 읽는 방식이 출처마다 달라지고, 같은 상위 티켓 아래 하위 작업들도 들쭉날쭉해진다. 곧 모바일 앱을 Flutter로 새로 만들 예정이라(`flutter-mobile-app`), 그 전에 **플랫폼과 상관없는 공통 리포트 형식**을 먼저 스펙으로 정하고 웹부터 맞춘다.

## What Changes

- 플랫폼 중립 **공통 리포트 형식**을 새 capability로 정의한다.
  - 입력 항목: 제목(선택), 재현 단계, 실제 결과(**필수**), 기대 결과, 오류 메모.
  - 맥락 섹션: 찍은 요소, 페이지 출처, 네트워크 상태, **테스트 환경**(새로 추가).
  - 섹션은 정해진 순서로 넣고, 빈 섹션은 뺀다. 본문 끝에 출처 표시 한 줄(`BugClip · 웹` 등)을 넣는다.
  - 제목 규칙: 비어 있으면 실제 결과의 첫 줄을 쓴다. 최대 150자이며, 일반 리포트와 빠른 리포트를 구분하지 않는다.
  - Jira 본문(ADF)과 Markdown을 같은 섹션 목록에서 만든다.
  - 첨부 파일 이름은 `bugclip-<순번>.<확장자>`로 통일한다.
- 웹에서 바뀌는 점:
  - **BREAKING(사용 흐름)** 일반 리포트에서도 제목이 선택 항목이 된다.
  - 전송 필수 조건이 "재현 단계·실제 결과·오류 메모 중 하나"에서 "실제 결과"로 바뀐다.
  - "테스트 환경 포함" 체크가 생긴다. 브라우저와 그 버전, OS, 창 크기를 넣는다.
  - 보내기 전에 **Jira에 올라갈 모양 미리보기**를 보여 준다.
  - 첨부·내려받기 파일 이름이 `bugclip-1.webm`, `bugclip-1.jpg`로 바뀐다.
- 같은 입력에서 같은 결과가 나오는지 확인할 **공용 예제 파일(fixture)**을 둔다. 웹 테스트가 먼저 쓰고, 이후 Flutter 테스트도 같은 파일로 같은 결과를 검증한다.

범위 밖:
- 모바일 앱 적용 → `flutter-mobile-app`. 그때까지 `android-qa-report` 스펙과 기존 Java 앱은 그대로 둔다.
- 여러 장 첨부 → `mobile-multi-attachments`. 다만 순번 규칙은 여러 장을 고려해 미리 정한다.
- Jira 연결 방식과 토큰 보관 → `remember-jira-connection`.

## Capabilities

### New Capabilities
- `bug-report-format`: 플랫폼과 상관없는 버그 리포트의 항목, 제목 규칙, 섹션 순서, 테스트 환경, Jira 본문·Markdown 표현, 첨부 이름 규칙.

### Modified Capabilities
- `web-bug-report`: 입력 항목·제목·필수 조건을 공통 형식으로 바꾸고, 테스트 환경 체크와 Jira 미리보기를 추가한다. 섹션 구성과 Markdown 요구사항은 공통 형식을 따르도록 바꾼다.
- `jira-delivery`: 이슈 본문은 공통 형식의 Jira 표현을 쓰고, 첨부 파일 이름은 공통 규칙을 따른다.

## Impact

- 코드:
  - `extension/jira.js`: `report`, `adf`, 첨부 이름 부분을 새 모듈 `extension/report-format.js`로 옮긴다.
  - `extension/report.js`, `extension/report.html`: 제목 규칙, 환경 체크, 미리보기, 파일 이름.
- 테스트:
  - `tests/jira.test.js`를 고친다.
  - `tests/report-format.test.js`를 새로 만든다.
  - 공용 예제 파일 `fixtures/report-format/*.json`을 둔다.
- 외부 API와 권한은 바뀌지 않는다. 새로 수집하는 정보는 사용자의 브라우저와 OS 정보뿐이고, 체크를 해제하면 넣지 않는다.
- 이미 만들어진 Jira 티켓은 바뀌지 않는다.
