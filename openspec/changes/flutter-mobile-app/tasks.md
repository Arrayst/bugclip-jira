## 1. 공통 규칙 (Dart)

- [x] 1.1 Flutter 앱 `mobile/`을 만든다. 패키지 `dev.arrayst.bugclip.mobile`, 앱 이름 BugClip, 기존 아이콘을 쓴다.
- [x] 1.2 `core/report_format.dart`를 만들고 `fixtures/report-format` 테스트를 통과시킨다.
- [x] 1.3 `core/jira.dart`를 만든다. connect, projects, types, parents, parent, create, attach, recent를 넣고 `fixtures/jira-connection` 테스트를 통과시킨다.
- [x] 1.4 `core/handoff.dart`를 만들고 `fixtures/jira-setup-handoff` 읽기 테스트를 통과시킨다.

## 2. 앱

- [x] 2.1 Android 공유 받기 채널과 갤러리 선택을 만든다. 형식과 20 MB를 검사한다.
- [x] 2.2 작성 화면을 만든다. 항목, 테스트 환경, 첨부 기본 켬을 넣는다.
- [x] 2.3 연결과 목적지 화면을 만든다. 연결, 프로젝트, 유형, 상위 후보, 최근 보낸 곳, 연결 기억을 넣는다.
- [x] 2.4 QR로 설정 받기를 만든다. 스캐너, 링크, 토큰을 가린 확인 창을 넣는다.
- [x] 2.5 전송을 만든다. 확인 창, 생성, 첨부, 재시도, 이슈 링크를 넣는다.

## 3. 빌드와 설치

- [x] 3.1 `flutter test`와 `flutter analyze`를 통과시킨다.
- [x] 3.2 디버그 APK를 빌드하고 샤오미 폰에 `adb install`로 설치한다.
- [x] 3.3 실제 폰에서 QR로 설정을 받고 스크린샷 1건을 보낸다. 결과를 Atlassian MCP로 확인한다. (2026-12-02 HPLAN-528: Chrome QR을 PC에서 해독해 딥링크로 전달 → 확인 창 → 연결 → 갤러리 PNG 첨부 → 버그(하위) HPLAN-390 아래, 푸터 `BugClip · Android`, 첨부 bugclip-1.png 확인. 버전 1.0.0·화면 가로세로 뒤바뀜은 0.6.0·실시간 크기로 고침)
