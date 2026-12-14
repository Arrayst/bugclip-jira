# Proposal

## Why

Atlassian은 API 토큰을 만들 때 **범위 포함 토큰**(`read:jira-work`, `write:jira-work`처럼 권한을 좁힌 토큰)을 권장합니다. 그런데 BugClip은 지금 `https://<팀>.atlassian.net`으로 바로 요청합니다. 범위 포함 토큰은 이 주소에서 인증되지 않아 401 오류가 나고, `https://api.atlassian.com/ex/jira/{cloudId}`로 보내야만 동작합니다.

처음 쓰는 사람이 막히는 곳도 두 군데입니다.
- 토큰을 어떻게 발급하는지 알기 어렵습니다.
- 하위 작업으로 보낼 상위 티켓(에픽 등)의 키를 직접 알아 와서 입력해야 합니다.

공개 배포 전에 "토큰 발급 → 연결 → 보낼 곳 고르기 → 기본값으로 저장"이 웹과 모바일에서 같은 흐름으로 끝나야 합니다.

## What Changes

- 일반 API 토큰과 범위 포함 API 토큰을 **둘 다** 받습니다.
  - 사용자는 토큰 종류를 고르지 않습니다.
  - 연결할 때 BugClip이 사이트 주소로 cloudId를 알아냅니다.
  - 어느 주소로 보내야 인증되는지도 BugClip이 판별합니다.
- 연결이 끝나면 고른 프로젝트의 **상위 티켓 후보 목록**을 Jira에서 불러옵니다.
  - 에픽을 먼저 보여 주고, 그다음 진행 중인 작업을 보여 줍니다.
  - 목록에서 고르거나 키를 직접 입력할 수 있습니다.
- 고른 상위 티켓을 지금처럼 "제보한 사이트 + Jira 사이트" 기본값으로 저장합니다. 이것이 사이트별 매핑입니다.
- 연결 칸에 **토큰 발급 방법** 안내를 붙입니다. 안내에는 Atlassian 토큰 페이지 링크와 필요한 범위를 넣습니다.
- 안내 문서 `docs/guides/jira-api-token.md`를 고칩니다.
  - 범위 포함 토큰을 기본으로 하고, 일반 토큰은 대안으로 둡니다.
  - 웹(Chrome 확장)과 모바일(Android, iOS) 초기 설정 방법을 모두 적습니다.
  - 지금까지 받은 스크린샷을 넣습니다.
- Chrome 권한 요청에 `https://api.atlassian.com`을 더합니다. 지금은 Jira 사이트 한 곳만 요청합니다.

## Capabilities

### New Capabilities
- `jira-connection`: 플랫폼 공통 Jira 연결 규칙입니다. 웹, Android, iOS가 함께 씁니다.
  - 토큰 종류 판별과 cloudId 조회
  - 요청 주소 선택
  - 상위 티켓 후보 조회
  - 연결 오류 안내 문구

### Modified Capabilities
- `jira-delivery`: 아래 요구사항이 바뀝니다.
  - **Jira Cloud 사이트만 연결**: 인증 방식이 `jira-connection`을 따르고, 권한 요청에 Atlassian API 주소가 더해집니다.
  - **기존 티켓의 하위 작업**: 상위 티켓을 목록에서 고를 수 있습니다.

## Impact

- **코드**
  - `extension/jira.js`: 요청 기준 주소, cloudId 조회, 상위 후보 조회를 고칩니다.
  - `extension/report.js`, `extension/report.html`: 연결 흐름, 후보 목록, 발급 안내를 고칩니다.
  - `extension/manifest.json`: 버전을 0.5.0으로 올립니다.
- **테스트**: `tests/jira.test.js`를 고치고, 공통 fixture `fixtures/jira-connection/`을 새로 만듭니다.
- **문서**: `docs/guides/jira-api-token.md`와 `docs/guides/images/`를 고칩니다.
- **모바일**
  - 지금 있는 Kotlin Android 시제품은 고치지 않습니다. Flutter로 다시 만들 예정이기 때문입니다.
  - 이 변경의 `jira-connection` 규칙과 fixture는 이어지는 `flutter-mobile-app` 변경에서 그대로 구현합니다.
  - 문서의 모바일 절은 그 흐름을 기준으로 씁니다.
- **외부 API**
  - `GET https://<site>/_edge/tenant_info`: 인증 없이 cloudId를 받습니다.
  - `https://api.atlassian.com/ex/jira/{cloudId}/rest/api/3/*`
  - `GET /rest/api/3/search/jql`
- **하위 호환**: 일반 토큰을 쓰는 기존 사용자는 이전과 같은 주소로 동작합니다.
