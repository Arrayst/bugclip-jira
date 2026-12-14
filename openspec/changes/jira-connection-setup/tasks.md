## 1. 공통 fixture

- [x] 1.1 `fixtures/jira-connection/`에 판별 fixture를 손으로 작성한다.
  - `base-plain.json`: 사이트 200
  - `base-scoped.json`: 사이트 401, tenant_info 정상, Atlassian API 200
  - `base-both-401.json`: 사이트와 Atlassian API 모두 401
  - `base-bad-cloudid.json`: cloudId가 UUID 형식이 아님
- [x] 1.2 `parents-order.json`을 작성한다. 입력은 에픽, 작업, 스토리가 섞인 search 응답이다. 기대값은 계층 우선 정렬과 "KEY · 유형 · 제목" 표시 문자열이다.

## 2. 연결 로직 (`extension/jira.js`)

- [x] 2.1 `base` 검사 함수를 만든다. 사이트 origin 또는 `https://api.atlassian.com/ex/jira/<uuid>`만 허용한다. `jira(config)`는 `config.base ?? site(config.site)`를 쓴다.
- [x] 2.2 `connect(config, transport)`를 만든다. 순서는 다음과 같다.
  1. 사이트 주소로 프로젝트 첫 페이지를 요청한다.
  2. 401이면 tenant_info로 cloudId를 받는다.
  3. Atlassian API 주소로 다시 요청한다.
  4. `{base, projects, client}`를 돌려준다.
  - 두 주소 모두 401이면 범위 안내가 붙은 문구로 실패한다.
- [x] 2.3 `parents(projectId)`를 만든다. search/jql을 호출하고, 하위 작업을 빼고, 계층 우선으로 정렬한다.
- [x] 2.4 `tests/jira-connection.test.js`를 만든다. 모든 fixture를 돌리고, 아래 두 가지를 확인한다.
  - 쓰기 요청(create, attach)이 다른 주소로 재시도되지 않는다.
  - Atlassian API 주소일 때 create와 attach 경로가 맞다.
  - `npm test`가 전부 통과해야 한다.

## 3. 확장 UI (`report.html`, `report.js`)

- [x] 3.1 권한 요청과 복원 확인을 바꾼다. 요청은 `[site/*, https://api.atlassian.com/*]`이고, 연결은 `connect()`로 한다. `jiraSession`에 `base`를 저장한다. `base`가 없는 기존 세션은 사이트 주소로 본다.
- [x] 3.2 하위 작업 모드에 `#parentPick` 후보 목록을 넣는다. 프로젝트를 바꾸거나 하위 모드를 켜면 불러오고, 고르면 키 칸을 채우고 `verifyParent()`를 부른다. 후보가 없으면 안내 문구를 띄운다. 사이트 기본값이 있으면 그 항목을 선택 상태로 둔다.
- [x] 3.3 연결 폼에 `<details>` **토큰 발급 방법**을 넣는다. 토큰 페이지 링크, Jira 앱, 두 범위, 일반 토큰도 된다는 안내를 담는다.
- [x] 3.4 `manifest.json`과 `package.json` 버전을 0.5.0으로 올린다.

## 3a. 최근 보낸 곳

- [x] 3a.1 `rememberRecent`, `withRecent` 순수 함수와 `fixtures/jira-connection/recent-first.json`을 만든다. 최대 5개, 최근 순, 중복 제거, 프로젝트별 필터를 확인한다.
- [x] 3a.2 상위 티켓 아래로 이슈를 만드는 데 성공하면 `recentParents[site]`와 `recentProject[site]`를 `chrome.storage.local`에 저장한다. 상위 목록에 "최근 보낸 곳" 묶음을 맨 위에 둔다. 기본 상위 티켓이 없으면 연결할 때 마지막 프로젝트를 미리 고른다.

## 3b. 화면 배치와 기본 첨부

- [x] 3b.1 `report.html`에서 보낼 곳 카드를 맨 위(01)로 옮긴다. 이슈 만들기 버튼, 재시도 버튼, 상태, 이슈 링크는 맨 아래 `.send-bar`에 둔다.
- [x] 3b.2 영상이나 스크린샷이 있으면 **Jira에 파일 첨부**를 기본으로 켠다. 안내 문구도 바꾼다.
- [x] 3b.3 01 칸을 `<details>`로 접었다 펴게 한다. 제목 줄에 목적지 요약을 보이고, 저장된 목적지로 준비가 끝나면 자동으로 접는다.
- [x] 3b.4 녹화를 MP4(H.264) 우선으로 바꾸고, 지원하지 않으면 WebM으로 저장한다. 첨부 허용 형식에 `video/mp4`를 더한다.

## 4. 문서

- [x] 4.1 `docs/guides/jira-api-token.md`를 다시 쓴다. 순서는 준비물 → 범위 포함 토큰 발급(기본) → 일반 토큰(대안) → 웹 초기 설정 → 모바일 초기 설정(Android, iOS) → 권한 → 오류 → 보안이다.
- [ ] 4.2 받은 스크린샷 6장을 문서에 연결한다. 01 사이트 주소, 05 확장 연결, 06 후보 목록 스크린샷은 구현 후 찍어서 넣는다. 민감한 값은 가린다.

## 5. 실제 확인

- [ ] 5.1 사용자의 범위 포함 토큰(`bugclip`)과 일반 토큰으로 각각 연결한다.
  - 사이트 주소 응답 코드를 실측하고, 판별 결과를 확인한다.
  - 403이 나오면 design을 다시 정한다.
- [ ] 5.2 범위 포함 토큰으로 HPLAN 프로젝트를 고르고, 후보 목록에서 에픽 HPLAN-3을 골라 이슈 1건과 첨부를 만든다. 결과는 Atlassian MCP로 확인한다.
