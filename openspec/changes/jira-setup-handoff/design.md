# Design

## Context
- 확장은 연결 후 `config={site,email,token,base}`를 메모리에 가지고 있습니다. 프로젝트와 확인된 상위 티켓(`parent`)도 화면 상태로 가지고 있습니다.
- 앱은 아직 Flutter로 만들기 전입니다. 이번 변경에서는 받는 쪽 규칙과 fixture만 정하고, 앱 구현은 `flutter-mobile-app`에서 합니다.

## Goals / Non-Goals
- **Goals**
  - PC의 확장 설정을 QR 한 번으로 앱에 옮깁니다.
  - 토큰이 노출되는 시간과 범위를 줄입니다.
- **Non-Goals**
  - 서버를 거쳐 넘기기
  - 기기끼리 페어링하기
  - 비밀번호로 QR 암호화하기. 6자리 PIN은 오프라인에서 무차별 대입으로 쉽게 풀리므로 보안 효과가 적고, 입력만 번거로워집니다.

## Decisions
1. **커스텀 스킴 `bugclip://setup?...`**
   - 앱 안의 스캐너로도 열 수 있고, 폰 기본 카메라로 찍어도 앱이 열립니다.
   - 값은 `URLSearchParams`로 인코딩합니다.
2. **QR 라이브러리는 `qrcode-generator` 2.0.4(MIT)를 `extension/vendor/`에 넣습니다.**
   - 직접 구현하는 것보다 검증된 코드라서 고릅니다.
   - 오류 정정은 M, 버전은 자동으로 정합니다.
   - 토큰을 포함해도 약 350바이트라서 버전 13 안팎으로 들어갑니다.
3. **QR은 SVG로 만들어 `<div>`에 넣습니다.**
   - `textContent`나 innerHTML 대신, 라이브러리의 `createSvgTag` 결과를 DOMParser로 파싱해서 svg 요소만 붙입니다.
   - 주소 문자열은 화면에 글자로 표시하지 않습니다.
4. **타이머**
   - `setTimeout` 60초가 지나면 svg를 지우고 주소 문자열 변수를 비웁니다.
   - 연결, 연결 끊기, 사이트나 토큰 입력이 바뀌면 바로 지웁니다.
5. **순수 함수**: `extension/handoff.js`에 두 함수를 둡니다.
   - `buildSetupLink(config,{project,parent,includeToken,now})`
   - `parseSetupLink(url,{now})`
   - 둘 다 시간을 인자로 받아서 fixture로 검사할 수 있게 합니다.

## Risks / Trade-offs
- **화면에 토큰이 담긴 QR이 보입니다.** 다음으로 줄입니다.
  - 버튼을 직접 눌러야만 보입니다.
  - 60초 뒤 숨깁니다.
  - 토큰 빼기를 고를 수 있습니다.
  - 만료 시각을 넣습니다.
  - 안내 문서에 경고를 적습니다.
  - 다만 만료 시각은 앱이 받아들이는 기한일 뿐입니다. 토큰 자체는 계속 유효하므로, 유출이 의심되면 토큰을 철회해야 한다고 안내합니다.
- **커스텀 스킴은 다른 앱이 같은 스킴을 가로챌 수 있습니다.** 앱 안의 스캐너를 기본으로 안내하고, 스킴은 보조로 둡니다. App Links는 공개 도메인이 생긴 뒤에 검토합니다.

## Open Questions
- 앱이 지원하는 최소 Android 버전에서 커스텀 스킴이 어떻게 동작하는지는 Flutter 변경에서 확인합니다.
