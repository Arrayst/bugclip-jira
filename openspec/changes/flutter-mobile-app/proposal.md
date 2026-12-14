# Proposal

## Why

Android 앱은 Kotlin 시제품이라 웹과 다르게 동작합니다.
- 티켓 형식이 웹과 다릅니다.
- 범위 포함 토큰을 쓸 수 없습니다.
- 에픽을 목록에서 고를 수 없습니다.
- 앱을 다시 켤 때마다 토큰을 넣어야 합니다.

iOS 앱은 아예 없습니다. 사내 발표와 실사용 전에 폰에서도 웹과 같은 규칙으로 Jira에 바로 보낼 수 있어야 합니다.

## What Changes

- `mobile/`에 Flutter 앱 **BugClip**을 새로 만듭니다. 대상은 Android와 iOS입니다.
  - Android 패키지는 `dev.arrayst.bugclip.mobile`입니다. 기존 Kotlin 시제품(`dev.arrayst.bugclip`)과 함께 설치할 수 있습니다.
- 리포트 형식은 `bug-report-format`을 따릅니다. 플랫폼은 Android, iOS입니다.
- 연결은 `jira-connection`을 따릅니다.
  - 일반 토큰과 범위 포함 토큰을 자동으로 판별합니다.
  - 상위 티켓 후보 목록과 최근 보낸 곳을 보여 줍니다.
- 설정은 `jira-setup-handoff`를 따릅니다.
  - **QR로 설정 받기**: 카메라로 PC의 QR을 찍습니다.
  - `bugclip://setup` 링크로 받기
- **이 기기에서 연결 기억**(선택, 기본 꺼짐)을 넣습니다.
  - 토큰은 Android Keystore와 iOS Keychain 기반 보안 저장소에만 둡니다.
  - **연결 끊기**를 누르면 지웁니다.
- 미디어를 받는 방법:
  - Android: 다른 앱의 **공유**로 받습니다.
  - Android와 iOS 공통: 앱 안에서 **갤러리에서 고르기**로 받습니다.
  - 받은 이미지나 영상은 기본으로 첨부합니다.
- 다른 앱 위에 뜨는 QA 버튼은 이번 범위에서 뺍니다. `android-bubble-capture`에서 합니다.
- iOS 공유 확장(Share Extension)도 이번 범위에서 뺍니다. iOS는 앱 안 갤러리 선택만 지원합니다.

## Capabilities

### New Capabilities
- `mobile-bug-report`: Flutter 앱의 리포트 흐름입니다. 받기, 작성, 목적지, 전송, 재시도, 연결 기억을 다룹니다.

### Modified Capabilities
(없음) `android-qa-report`는 Kotlin 시제품의 스펙으로 그대로 둡니다. 시제품은 `android-bubble-capture` 때 정리합니다.

## Impact

- 새 폴더 `mobile/`: Flutter 앱, Dart 코드, Android/iOS 설정
- 의존 패키지: `http`, `mobile_scanner`, `image_picker`, `flutter_secure_storage`, `shared_preferences`, `device_info_plus`, `package_info_plus`, `app_links`
- 공통 fixture(`fixtures/report-format`, `fixtures/jira-connection`, `fixtures/jira-setup-handoff`)를 Dart 테스트에서 그대로 읽습니다.
- 빌드
  - Android: 이 PC(Windows)에서 디버그 APK를 만들어 샤오미 테스트폰에 `adb install`로 설치합니다.
  - iOS: Mac이 필요해서 이번에는 빌드하지 않습니다.
