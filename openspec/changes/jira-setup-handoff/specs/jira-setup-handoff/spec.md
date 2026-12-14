## Purpose

Chrome 확장에서 마친 Jira 연결 설정을 QR 코드로 폰 앱에 넘깁니다. 앱에서 긴 토큰과 목적지를 다시 입력하지 않게 하는 것이 목적입니다.

## ADDED Requirements

### Requirement: 설정 주소 형식
설정 주소는 `bugclip://setup?` 뒤에 URL 인코딩된 값을 붙여야 한다(SHALL). 필수 값은 `v=1`, `site`, `email`, `exp`이다. 선택 값은 `token`, `base`, `project`, `parent`이다. `site`와 `base`는 `jira-connection` 규칙을 통과한 값이어야 한다(SHALL). `exp`는 만든 시각에서 10분 뒤의 Unix 초여야 한다(SHALL). 그 밖의 값은 넣어서는 안 된다(MUST NOT).

#### Scenario: 범위 포함 토큰 연결 설정
- **GIVEN** 확장이 `https://demo.atlassian.net`에 Atlassian API 주소로 연결되어 있고, 상위 티켓 `QA-3`이 확인되어 있다
- **WHEN** 설정 주소를 만든다
- **THEN** 주소에는 `v=1`, `site`, `email`, `token`, `base`, `project`, `parent=QA-3`, `exp`만 들어 있다

### Requirement: 확장에서 QR 보여 주기
**폰으로 설정 보내기** 버튼은 Jira에 연결된 상태에서만 눌러야 한다(SHALL). QR은 사용자가 누를 때만 보여야 한다(SHALL). QR은 60초가 지나거나, 닫거나, 연결이 바뀌면 지워야 한다(SHALL). **토큰 포함**은 기본으로 켜져 있어야 하고, 끄면 주소에서 `token`을 빼야 한다(SHALL). QR 내용은 저장소나 로그에 남겨서는 안 된다(MUST NOT).

#### Scenario: 60초 뒤 숨김
- **WHEN** QR을 띄우고 60초가 지난다
- **THEN** QR이 지워지고 "보안을 위해 QR을 숨겼어요. 다시 누르면 새로 만들어요." 안내가 보인다

#### Scenario: 토큰 빼기
- **WHEN** **토큰 포함**을 끄고 QR을 만든다
- **THEN** QR 주소에 `token`이 없다

### Requirement: 앱이 받는 규칙
앱은 QR을 찍거나 설정 주소를 열어 값을 받아야 한다(SHALL). `v`가 1이 아니거나, 필수 값이 빠졌거나, `site`나 `base`가 규칙에 맞지 않거나, `exp`가 지났으면 거부해야 한다(SHALL). 받은 값은 토큰을 가린 채 사용자에게 보여 주어야 한다(SHALL). 사용자가 확인한 뒤에만 연결해야 한다(SHALL). 토큰이 없으면 토큰 입력 칸만 비워 두어야 한다(SHALL).

#### Scenario: 만료된 QR
- **WHEN** `exp`가 지난 설정 주소를 연다
- **THEN** "만료된 QR이에요. PC에서 다시 띄워 주세요." 안내가 표시되고 아무 값도 채우지 않는다

#### Scenario: 확인 후 연결
- **WHEN** 올바른 설정 주소를 열고 사용자가 확인을 누른다
- **THEN** 사이트, 이메일, 토큰, 프로젝트, 상위 티켓이 채워지고 연결된다

### Requirement: 플랫폼 간 같은 해석
확장의 만들기와 앱의 읽기는 공통 fixture(`fixtures/jira-setup-handoff/`)로 같은 결과를 내야 한다(SHALL).

#### Scenario: 공통 fixture
- **WHEN** 확장과 앱 테스트가 같은 fixture를 쓴다
- **THEN** 만든 주소와 읽은 값이 fixture의 기대값과 같다
