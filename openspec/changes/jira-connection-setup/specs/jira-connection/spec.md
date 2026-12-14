## Purpose

BugClip이 웹, Android, iOS에서 같은 규칙으로 Jira Cloud에 연결합니다. 일반 API 토큰과 범위 포함 API 토큰을 모두 받고, 보낼 상위 티켓 후보를 불러옵니다.

## ADDED Requirements

### Requirement: 토큰 종류 자동 판별
사용자는 사이트 주소, 이메일, API 토큰만 입력해야 하며(SHALL), 토큰 종류를 고르게 해서는 안 된다(MUST NOT). 연결할 때는 먼저 사이트 주소로 읽기 요청을 보내야 한다(SHALL). 그 요청이 401이면 Atlassian API 주소(`https://api.atlassian.com/ex/jira/{cloudId}`)로 같은 읽기 요청을 한 번 더 보내야 한다(SHALL). 성공한 주소를 그 연결의 요청 주소로 써야 한다(SHALL).

#### Scenario: 일반 토큰
- **WHEN** 사용자가 일반 API 토큰으로 연결한다
- **THEN** 사이트 주소로 프로젝트 목록을 불러오고, 이후 요청도 사이트 주소로 보낸다

#### Scenario: 범위 포함 토큰
- **GIVEN** 사이트 주소 요청이 401을 응답한다
- **WHEN** Atlassian API 주소로 다시 보낸 읽기 요청이 성공한다
- **THEN** 프로젝트 목록을 표시하고, 이슈 생성과 첨부도 Atlassian API 주소로 보낸다

### Requirement: cloudId 조회
cloudId는 사용자가 입력하지 않아야 하며(SHALL), 사이트의 공개 정보 주소(`/_edge/tenant_info`)에서 인증 없이 받아야 한다(SHALL). 받은 cloudId가 UUID 형식이 아니면 Atlassian API 주소를 쓰지 않아야 한다(MUST NOT).

#### Scenario: cloudId를 받지 못함
- **GIVEN** 사이트 주소 요청이 401을 응답했다
- **WHEN** cloudId 조회가 실패하거나 형식이 잘못됐다
- **THEN** "이메일과 API 토큰을 확인해 주세요." 안내를 표시하고, Atlassian API 주소로는 요청을 보내지 않는다

### Requirement: 쓰기 요청은 판별에 쓰지 않음
토큰 종류 판별에는 읽기 요청만 써야 한다(SHALL). 이슈 생성과 첨부 같은 쓰기 요청은 실패해도 다른 주소로 자동 재시도해서는 안 된다(MUST NOT).

#### Scenario: 생성 중 401
- **WHEN** 연결된 뒤 이슈 생성 요청이 401을 응답한다
- **THEN** 오류 안내만 표시하고 다른 주소로 다시 보내지 않는다

### Requirement: 연결 오류 안내
두 주소 모두 401이면 이메일과 토큰을 확인하라는 안내를 보여야 한다(SHALL). 이 안내에는 범위 포함 토큰에 필요한 범위(`read:jira-work`, `write:jira-work`)를 함께 적어야 한다(SHALL). 서버 오류 본문은 보여서는 안 된다(MUST NOT).

#### Scenario: 범위가 빠진 토큰
- **WHEN** 두 주소 모두 401을 응답한다
- **THEN** "이메일과 API 토큰을 확인해 주세요. 범위 포함 토큰이면 read:jira-work, write:jira-work가 있어야 해요." 안내가 표시된다

### Requirement: 상위 티켓 후보 조회
프로젝트를 고르면 그 프로젝트에서 완료되지 않은 상위 티켓 후보를 최대 50개 불러와야 한다(SHALL). 하위 작업은 후보에서 빼야 한다(SHALL). 정렬은 에픽 같은 상위 계층 유형을 먼저, 그다음 최근 수정 순이어야 한다(SHALL). 각 후보는 키, 유형, 제목을 보여야 한다(SHALL).

#### Scenario: 에픽이 먼저
- **GIVEN** 프로젝트에 진행 중인 에픽 `QA-3`와 작업 `QA-10`이 있다
- **WHEN** 사용자가 그 프로젝트를 고른다
- **THEN** 후보 목록에 `QA-3`이 `QA-10`보다 먼저 나온다

#### Scenario: 후보 없음
- **WHEN** 완료되지 않은 상위 후보가 없다
- **THEN** "고를 수 있는 상위 티켓이 없어요. 키를 직접 입력해 주세요." 안내가 표시된다

### Requirement: 토큰 발급 안내
연결 입력 화면에서 토큰 발급 방법을 바로 볼 수 있어야 한다(SHALL). 안내에는 Atlassian API 토큰 페이지 주소와 필요한 범위(`read:jira-work`, `write:jira-work`)가 있어야 한다(SHALL).

#### Scenario: 처음 연결하는 사용자
- **WHEN** 사용자가 연결 칸의 **토큰 발급 방법**을 연다
- **THEN** 토큰 페이지 링크, 앱으로 Jira를 고르라는 안내, 두 범위 이름이 보인다

### Requirement: 플랫폼 간 같은 판별 결과
웹, Android, iOS는 같은 응답에 대해 같은 요청 주소, 같은 후보 순서, 같은 오류 문구를 내야 한다(SHALL). 이는 공통 fixture로 확인해야 한다(SHALL).

#### Scenario: 공통 fixture
- **WHEN** 각 플랫폼 테스트가 `fixtures/jira-connection/`의 응답을 입력으로 쓴다
- **THEN** 각 플랫폼의 결과가 fixture의 기대값과 같다

### Requirement: 최근 보낸 곳 우선 표시
이슈를 상위 티켓 아래로 만들면 그 상위 티켓을 Jira 사이트별 "최근 보낸 곳"으로 기억해야 한다(SHALL). 최대 5개, 최근 순이어야 한다(SHALL). 상위 티켓 목록은 "최근 보낸 곳"을 맨 위에 두고, 나머지 후보는 중복 없이 그 아래에 두어야 한다(SHALL). 마지막으로 보낸 프로젝트도 기억해야 한다(SHALL). 기본 상위 티켓이 없으면 연결할 때 그 프로젝트를 미리 골라야 한다(SHALL). 토큰은 이 기록에 넣어서는 안 된다(MUST NOT).

#### Scenario: 최근 보낸 에픽이 맨 위
- **GIVEN** 사용자가 `QA-7` 아래로 이슈를 보낸 적이 있다
- **WHEN** 같은 프로젝트의 상위 티켓 목록을 연다
- **THEN** `QA-7`이 "최근 보낸 곳" 묶음 맨 위에 있고, 아래 후보 목록에는 `QA-7`이 다시 나오지 않는다

#### Scenario: 마지막 프로젝트 미리 선택
- **GIVEN** 기본 상위 티켓이 없고, 마지막으로 QA 프로젝트에 보냈다
- **WHEN** 다시 연결한다
- **THEN** 프로젝트가 QA로 미리 선택된다
