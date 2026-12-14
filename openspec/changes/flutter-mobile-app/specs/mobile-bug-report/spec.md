## Purpose

Android와 iOS의 Flutter 앱에서 스크린샷이나 영상을 받습니다. 웹과 같은 형식과 연결 규칙으로 Jira에 보냅니다.

## ADDED Requirements

### Requirement: 미디어 받기
Android 앱은 다른 앱의 **공유**로 이미지나 영상 한 개를 받아야 한다(SHALL). 두 플랫폼 모두 앱 안에서 갤러리에서 한 개를 고를 수 있어야 한다(SHALL). JPEG, PNG, WebP, MP4, MOV만 받아야 한다(SHALL). 20 MB를 넘으면 "첨부는 20 MB까지 가능해요." 안내와 함께 거부해야 한다(SHALL). 받은 파일은 미리보기와 함께 **Jira에 파일 첨부**가 켜진 상태여야 한다(SHALL).

#### Scenario: 스크린샷 공유
- **WHEN** 갤러리에서 스크린샷을 **공유 → BugClip**으로 보낸다
- **THEN** 작성 화면에 이미지 미리보기가 보이고 첨부가 켜져 있다

#### Scenario: 큰 영상
- **WHEN** 25 MB 영상을 고른다
- **THEN** "첨부는 20 MB까지 가능해요." 안내가 보이고 첨부되지 않는다

### Requirement: 웹과 같은 리포트
작성 화면은 `bug-report-format`의 항목을 받아야 한다(SHALL). 항목은 제목(선택), 재현 단계, 실제 결과(필수), 기대 결과, 오류 메모, 테스트 환경 포함이다. 본문은 그 형식의 Jira 본문 규칙을 따라야 한다(SHALL). 마지막 줄은 `BugClip · Android` 또는 `BugClip · iOS`이어야 한다(SHALL). 테스트 환경은 "BugClip <Android|iOS> <버전> · <기종> · <OS 버전> · <가로>×<세로>" 형식이어야 한다(SHALL).

#### Scenario: 공통 fixture
- **WHEN** Dart 테스트가 `fixtures/report-format/`을 실행한다
- **THEN** 모든 fixture의 제목, 섹션, Jira 본문, Markdown이 기대값과 같다

### Requirement: 웹과 같은 연결 규칙
앱은 `jira-connection`의 토큰 판별, cloudId 조회, 상위 후보 조회, 최근 보낸 곳 규칙을 따라야 한다(SHALL). 연결이 끝나면 프로젝트, 이슈 유형, 상위 티켓을 고를 수 있어야 한다(SHALL). 마지막에 보낸 곳을 미리 골라 두어야 한다(SHALL).

#### Scenario: 공통 fixture
- **WHEN** Dart 테스트가 `fixtures/jira-connection/`을 실행한다
- **THEN** 요청 주소, 호출 순서, 오류 문구, 후보 순서가 기대값과 같다

### Requirement: QR로 설정 받기
앱은 **QR로 설정 받기**에서 카메라로 QR을 읽어야 한다(SHALL). `bugclip://setup` 링크로 열려도 같은 값을 받아야 한다(SHALL). 받은 값은 `jira-setup-handoff` 규칙으로 검사해야 한다(SHALL). 토큰을 가린 확인 창에서 사용자가 승인한 뒤에만 연결해야 한다(SHALL).

#### Scenario: PC QR 찍기
- **WHEN** PC 확장에서 띄운 QR을 찍고 확인을 누른다
- **THEN** 사이트, 이메일, 토큰, 프로젝트, 상위 티켓이 채워지고 연결된다

### Requirement: 이 기기에서 연결 기억
**이 기기에서 연결 기억**은 기본으로 꺼져 있어야 한다(SHALL). 켜면 토큰을 플랫폼 보안 저장소(Android Keystore, iOS Keychain)에만 저장해야 한다(SHALL). 일반 설정 파일이나 로그에 토큰을 남겨서는 안 된다(MUST NOT). **연결 끊기**를 누르면 저장한 토큰을 지워야 한다(SHALL).

#### Scenario: 앱 다시 켜기
- **GIVEN** 연결 기억을 켜고 연결했다
- **WHEN** 앱을 완전히 닫았다가 다시 연다
- **THEN** 토큰 입력 없이 연결되고, 마지막에 보낸 곳이 골라져 있다

### Requirement: 전송과 재시도
전송 전에 목적지와 첨부 여부를 확인받아야 한다(SHALL). 생성 결과가 불확실하면 자동으로 다시 보내지 않아야 한다(SHALL). 이슈는 만들어졌는데 첨부만 실패하면 같은 이슈에 **파일만 다시 첨부**할 수 있어야 한다(SHALL). 첨부 이름은 `bugclip-1.<확장자>`여야 한다(SHALL).

#### Scenario: 첨부와 함께 제보
- **WHEN** 이미지를 받고 실제 결과를 쓴 뒤 보내기를 승인한다
- **THEN** 이슈가 만들어지고 `bugclip-1.jpg`(또는 png, webp)가 첨부되며 이슈 링크가 보인다
