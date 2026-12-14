# Design

## Context

- `extension/jira.js`의 `jira(config)`는 모든 요청을 `site(config.site)+'/rest/api/3/'`로 보냅니다.
- 연결 흐름은 `report.js`의 `connect.onsubmit` → `loadProjects` → `jira(config).projects()`입니다.
- 권한은 사이트 origin 하나만 `chrome.permissions.request`로 받습니다. manifest의 `optional_host_permissions`는 이미 `https://*/*`라서 manifest는 바꿀 필요가 없습니다.
- 상위 티켓은 키를 직접 입력하고 `parent(key)`로 확인합니다. 사이트별 기본값(`siteParents`)도 이미 있습니다.
- 범위 포함 토큰은 사이트 주소로 요청하면 401이 납니다. 토큰을 만들 때 Atlassian 화면에도 "Cloud ID로 요청 URL을 구성해야 합니다"라고 나옵니다.
- 모바일은 `flutter-mobile-app` 변경에서 새로 만듭니다. 그래서 이번 변경은 판별 규칙을 공통 fixture로 남기고, 웹에만 구현합니다.

## Goals / Non-Goals

**Goals**
- 일반 토큰과 범위 포함 토큰을 자동으로 판별합니다. 기존 일반 토큰 사용자의 동작은 바뀌지 않습니다.
- 상위 티켓 후보 목록을 보여 줍니다. 에픽을 먼저 보여 줍니다.
- 안내 문서에 웹과 모바일 초기 설정을 적고, 확장 안에서도 발급 안내를 보여 줍니다.

**Non-Goals**
- OAuth 2.0(3LO) 로그인은 하지 않습니다.
- Kotlin Android 시제품은 고치지 않습니다.
- 하위 유형 선택 규칙은 바꾸지 않습니다. 에픽 아래에 일반 유형을 쓰게 하는 일도 하지 않습니다.
- 여러 사이트에 동시에 연결하는 일은 하지 않습니다.

## Decisions

### 1. 판별 순서: 사이트 주소 먼저, 401일 때만 Atlassian API 주소
- 일반 토큰 사용자는 요청 수가 지금과 같습니다.
- 일반 토큰이 Atlassian API 주소에서 되는지는 확실하지 않습니다. 그래서 사이트 주소를 기본으로 둡니다.
- 판별은 `connect` 안에서 사이트 주소의 `GET /rest/api/3/myself`로 합니다. 읽기라서 다시 보내도 안전합니다.
  - 실측 결과(2026-12-02): 범위 포함 토큰을 사이트 주소로 보내면 401이 아니라 익명 사용자로 처리되어 `project/search`가 **빈 목록(200)**을 돌려줬습니다. 그래서 프로젝트 목록으로는 판별할 수 없습니다.
  - `/myself`는 익명이면 401을 돌려줍니다. 200이면 같은 주소로 프로젝트를 불러옵니다.
- 다른 안: 매번 둘 다 시도하는 방식은 쓰기 요청 중복 위험이 있어서 버렸습니다. 토큰 형식으로 판별하는 방식은 Atlassian이 공개한 규칙이 아니라서 버렸습니다.

### 2. cloudId는 `GET https://<site>/_edge/tenant_info`
- 인증 없이 `{"cloudId":"<uuid>"}`를 돌려줍니다. 사이트 호스트 권한이 있으면 CORS 제약이 없습니다.
- UUID 정규식으로 검사합니다. 통과한 값만 `https://api.atlassian.com/ex/jira/<cloudId>`에 넣고, `encodeURIComponent`를 거칩니다.
- 사이트 주소 요청이 401일 때만 조회합니다. 일반 토큰 사용자는 이 요청을 보내지 않습니다.

### 3. 연결 결과는 `base`로 들고 다닙니다
- `jira(config)`는 `config.base`가 있으면 그것을, 없으면 사이트 origin을 씁니다.
- `base`는 `site(x)`가 통과한 origin이거나, `api.atlassian.com/ex/jira/<uuid>` 형식만 허용합니다. 그 밖의 값은 `site()`처럼 예외를 던집니다.
- `connect(config, transport)`라는 새 함수가 판별을 맡고, `{client, base, projects}`를 돌려줍니다.
- 연결 유지(`jiraSession`)에는 `base`도 함께 저장합니다. 복원할 때 다시 검사합니다.
- 이슈 링크(`/browse/KEY`)는 계속 사이트 주소를 씁니다.

### 4. 권한 요청은 두 origin을 한 번에
- 범위 포함 토큰인지 알게 되는 시점은 `await` 뒤라서, 그때는 사용자 제스처가 사라져 권한 창을 띄울 수 없습니다.
- 그래서 처음 `permissions.request`에서 `[site/*, https://api.atlassian.com/*]`를 함께 요청합니다.
- 연결 유지를 복원할 때도 두 권한을 모두 `contains`로 확인합니다.

### 5. 상위 후보는 `GET /rest/api/3/search/jql`
- JQL: `project = <id> AND statusCategory != Done AND issuetype not in subTaskIssueTypes() ORDER BY updated DESC`
- 받는 필드는 `summary`, `issuetype`이고, `maxResults=50`, 1페이지만 받습니다.
- 정렬은 클라이언트에서 `issuetype.hierarchyLevel` 내림차순으로 하고, 같은 계층 안에서는 원래 순서(updated)를 지킵니다.
- 에픽 이름은 언어마다 다릅니다("Epic", "에픽"). 그래서 이름이 아니라 계층 값을 씁니다.
- UI는 하위 작업 모드의 상위 키 칸 위에 `<select id="parentPick">`를 둡니다. 항목은 "QA-3 · 에픽 · 제목" 형식이고, 텍스트는 `textContent`로만 넣습니다.
- 항목을 고르면 키 칸을 채우고 기존 `verifyParent()`를 부릅니다. 직접 입력도 그대로 됩니다.
- 사이트 기본값이 있으면 지금처럼 자동으로 채웁니다. 목록에도 있으면 그 항목을 선택 상태로 둡니다.

### 6. 공통 fixture `fixtures/jira-connection/`
- `base-*.json`: 입력은 사이트 응답 상태, tenant_info 본문, Atlassian API 응답 상태입니다. 기대값은 base 또는 오류 문구입니다.
- `parents-order.json`: 입력은 search 응답입니다. 기대값은 후보 키 순서와 표시 문자열입니다.
- 판별 로직은 transport를 주입받는 순수 함수로 만들어 fixture로 돌립니다. Dart 쪽도 같은 fixture를 읽습니다.

### 7. 안내
- 연결 폼에 `<details>`로 **토큰 발급 방법**을 넣습니다. 내용은 다음과 같습니다.
  - Atlassian 토큰 페이지 링크
  - "범위를 포함하여 API 토큰 만들기 → 앱 Jira → `read:jira-work`, `write:jira-work`" 3줄
  - 일반 토큰도 된다는 한 줄
- 저장소가 아직 비공개라서 문서 링크는 공개 뒤에 넣습니다.
- `docs/guides/jira-api-token.md` 구성: 준비물 → 토큰 발급(범위 포함 기본, 일반 토큰 대안) → 웹 초기 설정(연결 → 프로젝트 → 상위 고르기 → 기본값 저장) → 모바일 초기 설정(Android, iOS) → 권한 → 오류 → 보안
- 스크린샷: 이미 받은 6장에 더해 아래가 필요합니다. 사용자가 찍거나, 구현 뒤에 함께 찍습니다.
  - 01 사이트 주소
  - 05 확장 연결 화면
  - 06 후보 목록 화면

## Risks / Trade-offs

- **일반 토큰이 Atlassian API 주소에서도 되는가**: 판별 순서상 문제는 없습니다. 다만 사이트 주소가 401이고 API 주소가 200이면 범위 포함 토큰으로 봅니다. 결과만 맞으면 됩니다.
- **범위 포함 토큰을 사이트 주소에서 401이 아니라 403으로 거부하는 경우**: 403은 판별하지 않고 권한 오류로 안내합니다. 구현할 때 사용자의 실제 `bugclip` 범위 포함 토큰으로 상태 코드를 확인합니다. 403이 나오면 판별 조건에 넣을지 다시 정합니다.
- **`/_edge/tenant_info`는 공식 REST 문서에 없는 주소입니다**: 대신 쓸 수 있는 `GET https://api.atlassian.com/oauth/token/accessible-resources`는 OAuth 전용이라 쓸 수 없습니다. 조회가 실패하면 오류 안내로 끝나고, 일반 토큰 사용에는 영향이 없습니다.
- **권한 창에 `api.atlassian.com`이 추가로 보입니다**: 일반 토큰 사용자에게도 보입니다. 안내 문서와 권한 문구에서 설명합니다.
- **후보는 50개까지만 받습니다**: 큰 프로젝트에서는 원하는 에픽이 안 보일 수 있습니다. 직접 입력이 남아 있고, 정렬이 에픽 우선이라 대부분은 목록 안에 들어옵니다.

## Migration Plan

- 버전을 0.5.0으로 올립니다.
- 기존 `jiraSession`에 `base`가 없으면 사이트 주소로 간주합니다. 이것으로 하위 호환이 됩니다.
- 확장을 다시 로드한 뒤 첫 연결에서 권한 창이 한 번 더 뜰 수 있습니다(`api.atlassian.com`).

## Open Questions

- 범위 포함 토큰을 사이트 주소에 보냈을 때 실제로 받는 상태 코드는 무엇인가 (401 또는 403). 구현 중 실측합니다.
- 일반 토큰이 Atlassian API 주소에서도 동작하는지. 참고용으로만 확인합니다.
