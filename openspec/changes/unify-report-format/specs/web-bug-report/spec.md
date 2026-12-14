# Spec Delta

## MODIFIED Requirements

### Requirement: 리포트 입력 항목
리포트 화면은 제목, 재현 단계, 실제 결과, 기대 결과, 오류 메시지·추가 메모 입력란을 제공해야 한다(SHALL). 항목의 필수 여부와 제목 규칙은 `bug-report-format`을 따라야 하며(SHALL), 녹화 후 연 리포트와 빠른 리포트(스크린샷·사이트 버튼에서 연 리포트)를 구분하지 않아야 한다(SHALL). 실제 결과가 비어 있으면 Jira 전송과 Markdown 저장을 막고 실제 결과 입력란으로 이동해야 한다(SHALL).

#### Scenario: 일반 리포트에 제목 없음
- **WHEN** 녹화 후 연 리포트에서 제목 없이 실제 결과에 "결제 확인 로딩 멈춤"을 적고 Jira 이슈 만들기를 누른다
- **THEN** 제목은 "결제 확인 로딩 멈춤"으로 정해지고 전송 확인 창이 뜬다

#### Scenario: 실제 결과 없음
- **WHEN** 재현 단계만 적고 Jira 이슈 만들기를 누른다
- **THEN** "실제 결과를 적어 주세요." 안내가 표시되고 실제 결과 입력란으로 이동하며 전송되지 않는다

#### Scenario: 빠른 리포트 제목 자동
- **WHEN** 스크린샷 빠른 리포트에서 제목을 비우고 실제 결과에 "저장 버튼 무반응"을 적는다
- **THEN** 제목은 "저장 버튼 무반응"이 된다

### Requirement: 리포트 섹션 구성
리포트 본문은 `bug-report-format`의 섹션 순서와 빈 섹션 제외 규칙을 따라야 한다(SHALL). 찍은 요소, 페이지 출처, 네트워크 상태, 테스트 환경 섹션은 각각의 포함 조건을 만족할 때만 넣어야 한다(SHALL).

#### Scenario: 일부만 작성
- **WHEN** 실제 결과와 기대 결과만 적고 테스트 환경 포함을 끈다
- **THEN** 본문에는 "실제 결과", "기대 결과" 두 섹션만 들어간다

### Requirement: 첨부 미리보기와 선택
리포트 화면은 저장된 영상 또는 스크린샷을 미리 보여 주고 파일로 저장할 수 있게 해야 한다(SHALL). 저장 파일 이름은 `bug-report-format`의 첨부 파일 이름 규칙을 따라야 한다(SHALL). Jira 첨부는 사용자가 **Jira에 파일 첨부**를 체크했을 때만 해야 한다(SHALL).

#### Scenario: 첨부 체크 안 함
- **WHEN** 영상이 있지만 첨부 체크를 켜지 않고 Jira로 보낸다
- **THEN** 이슈만 만들어지고 영상은 올라가지 않는다

#### Scenario: 스크린샷 저장
- **WHEN** 스크린샷 빠른 리포트에서 **첨부 저장**을 누른다
- **THEN** `bugclip-1.jpg` 파일이 내려받아진다

### Requirement: Markdown 내보내기
사용자는 Jira 없이 리포트를 Markdown 파일(`bugclip-report.md`)로 저장할 수 있어야 한다(SHALL). 파일 내용은 `bug-report-format`의 Markdown 표현과 같아야 한다(SHALL).

#### Scenario: Markdown 저장
- **WHEN** 제목 없이 실제 결과에 "멈춤"만 적고 **Markdown 저장**을 누른다
- **THEN** `# 멈춤`과 `## 실제 결과` 섹션이 담긴 `bugclip-report.md`가 내려받아진다

## ADDED Requirements

### Requirement: 테스트 환경 포함 선택
리포트 화면은 **테스트 환경 포함** 체크를 제공해야 하며 기본으로 켜져 있어야 한다(SHALL). 체크 옆에 들어갈 내용(BugClip 버전, 브라우저와 주 버전, OS, 화면 해상도)을 그대로 보여 줘야 한다(SHALL). 체크를 끄면 Jira와 Markdown 모두에서 테스트 환경 섹션을 빼야 한다(SHALL).

#### Scenario: 들어갈 내용 확인
- **WHEN** 리포트 화면을 연다
- **THEN** 테스트 환경 체크가 켜져 있고 옆에 "BugClip 웹 0.4.0 · Chrome 131 · Windows · 1920×1080" 같은 실제 값이 보인다

### Requirement: Jira 모양 미리보기
리포트 화면은 입력이 바뀔 때마다 Jira에 올라갈 제목과 본문 섹션을 미리 보여 줘야 한다(SHALL). 미리보기는 실제로 전송할 데이터와 같은 결과에서 만들어야 하며(SHALL), 첨부를 켰다면 올라갈 첨부 파일 이름도 보여 줘야 한다(SHALL).

#### Scenario: 입력하며 미리보기
- **WHEN** 실제 결과에 "멈춤"을 적고 첨부를 켠 영상 리포트를 본다
- **THEN** 미리보기에 제목 "멈춤", "실제 결과" 섹션, 첨부 `bugclip-1.webm`이 보인다
