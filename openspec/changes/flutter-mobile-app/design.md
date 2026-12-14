# Design

## Context
- 웹 규칙은 순수 함수와 공통 fixture로 정리되어 있습니다.
  - `report-format.js`, `jira.js`(connect, parents, recent), `handoff.js`
- Windows PC에서 Android만 빌드할 수 있습니다. Android SDK와 JBR은 있습니다.
- 샤오미 테스트폰은 USB 디버깅으로 설치합니다.

## Goals / Non-Goals
- **Goals**
  - 웹과 같은 결과를 냅니다. fixture로 확인합니다.
  - QR 한 번으로 설정합니다.
  - 공유 → 한 줄 → 보내기로 끝납니다.
- **Non-Goals**
  - 오버레이 버튼, 화면 녹화
  - iOS 공유 확장
  - 여러 파일 첨부
  - 스토어 배포

## Decisions
1. **폴더 구조** `mobile/lib/`
   - `core/report_format.dart`, `core/jira.dart`, `core/handoff.dart`: 순수 Dart. 웹 함수와 1:1로 대응합니다.
   - `app/`: 화면
   - `platform/`: 공유 받기, 보안 저장
   - 테스트(`mobile/test/`)는 `../fixtures/`를 직접 읽습니다.
2. **Android 공유 받기는 직접 만든 플랫폼 채널로 합니다.**
   - `MainActivity`가 `ACTION_SEND` 인텐트의 스트림을 캐시 폴더로 복사하고, 경로를 `bugclip/share` 채널로 넘깁니다.
   - 플러그인을 쓰지 않아 의존이 하나 줄고, 동작도 직접 통제할 수 있습니다.
3. **HTTP는 `package:http`를 씁니다.** 웹과 같이 리다이렉트를 따르지 않고, 45초 타임아웃을 둡니다. 서버 오류 본문은 버립니다.
4. **연결 기억**
   - 토큰은 `flutter_secure_storage`(Android는 EncryptedSharedPreferences/Keystore)에만 둡니다.
   - 사이트, 이메일, base, 최근 보낸 곳은 `shared_preferences`에 둡니다.
5. **QR**
   - `mobile_scanner`로 카메라를 엽니다. 첫 번째로 읽힌 `bugclip://setup` 값만 처리합니다.
   - `app_links`로 링크를 받습니다.
   - 파싱은 `core/handoff.dart`가 합니다.
6. **패키지 이름**은 `dev.arrayst.bugclip.mobile`, 앱 이름은 "BugClip"입니다. 아이콘은 기존 시제품 아이콘을 가져옵니다.

## Risks / Trade-offs
- **샤오미(MIUI/HyperOS) 설치 제한**: USB로 설치할 때 "USB로 설치" 허용이 필요할 수 있습니다. 개발자 옵션 안내로 해결합니다.
- **Flutter 첫 빌드가 오래 걸립니다**: Gradle 의존을 내려받기 때문입니다. 한 번만 걸립니다.
- **영상 미리보기가 없습니다**: 미리보기는 이미지만 보여 주고, 영상은 이름과 크기만 표시합니다. 의존을 줄이기 위한 선택입니다.
