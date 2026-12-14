## MODIFIED Requirements

### Requirement: Jira Cloud 사이트만 연결
연결 대상은 `https://<이름>.atlassian.net` 형식의 Jira Cloud 사이트여야 한다(SHALL). 경로, 쿼리, 포트, 사용자 정보가 붙은 주소는 거부해야 한다(SHALL). 인증은 이메일과 API 토큰을 쓰는 Basic 인증이어야 하며, 일반 토큰과 범위 포함 토큰을 `jira-connection` 규칙에 따라 모두 받아야 한다(SHALL). 연결할 때는 그 사이트와 `https://api.atlassian.com`, 이 두 호스트 권한만 요청해야 한다(SHALL).

#### Scenario: 잘못된 사이트 주소
- **WHEN** 사용자가 `https://demo.atlassian.net.fake.org`를 입력한다
- **THEN** "https://팀이름.atlassian.net 형식으로 입력해 주세요." 안내가 표시되고 요청을 보내지 않는다

#### Scenario: 연결만 하기
- **WHEN** 사용자가 **연결하고 프로젝트 불러오기**를 누른다
- **THEN** 프로젝트 목록만 불러오고 이슈나 첨부는 만들지 않는다

#### Scenario: 권한 요청 범위
- **WHEN** 사용자가 `https://demo.atlassian.net`으로 처음 연결한다
- **THEN** Chrome 권한 창이 `https://demo.atlassian.net`과 `https://api.atlassian.com` 두 곳만 묻는다

### Requirement: 기존 티켓의 하위 작업
사용자는 **기존 티켓의 하위 작업으로 만들기**를 켜고 상위 티켓을 정해 하위 작업으로 보낼 수 있어야 한다(SHALL). 상위 티켓은 불러온 후보 목록에서 고르거나 키를 직접 입력할 수 있어야 한다(SHALL). 어느 방법이든 상위 티켓을 다시 조회해 확인해야 한다(SHALL). 확인하면 프로젝트를 상위 티켓의 프로젝트로 맞춰야 하고, 하위 유형 중 "버그(하위)"류가 있으면 기본으로 골라야 한다(SHALL). 이미 하위 작업인 티켓은 상위로 쓸 수 없어야 한다(SHALL).

#### Scenario: 상위 티켓 확인
- **WHEN** 사용자가 `QA-42`를 입력하고 **상위 티켓 확인**을 누른다
- **THEN** 상위 제목이 표시되고 프로젝트가 QA-42의 프로젝트로 바뀐다

#### Scenario: 목록에서 에픽 고르기
- **WHEN** 사용자가 후보 목록에서 에픽 `QA-3`을 고른다
- **THEN** 상위 티켓 키 칸에 `QA-3`이 채워지고 확인된 상위 제목이 표시된다

#### Scenario: 하위 작업을 상위로 입력
- **WHEN** 하위 작업인 티켓 키를 입력하고 확인한다
- **THEN** "이미 하위 작업인 티켓은 상위로 선택할 수 없어요." 안내가 표시된다
