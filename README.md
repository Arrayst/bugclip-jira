# BugClip for Jira

브라우저 탭에서 재현 영상을 녹화하고, 재현 단계/실제 결과/기대 결과/오류 메모와 함께 **내가 고른 Jira Cloud 프로젝트**로 보냅니다. 첨부된 HTML Feedback Kit의 브라우저 내 작성과 Markdown 내보내기 흐름을 가져왔고, 기존 요소 클릭 메모 방식은 `examples/html-feedback-kit/`에 별도로 보존했습니다. 확장에는 화면에 스크립트를 심을 필요가 없습니다. 클릭 핀과 자동 콘솔 수집은 이 버전에 포함하지 않습니다.

## 사용
1. Chrome 116 이상에서 `chrome://extensions`를 열어 개발자 모드를 켭니다. **압축해제된 확장 프로그램을 로드합니다**에서 이 리포의 `extension` 폴더를 선택합니다.
2. 테스트할 웹 탭에서 확장 아이콘 → **현재 탭 녹화 시작**. 문제를 재현한 뒤 같은 아이콘 → **녹화 끝내고 버그 쓰기**. 최대 2분에서 자동 종료되며 이후 **리포트 열기**로 들어갈 수 있습니다.
3. 영상과 메모를 살펴봅니다. Jira 없이 **WebM 저장**, **Markdown 저장**도 가능합니다.
4. Jira Cloud 사이트, 이메일, 조직 정책이 허용하는 해당 사이트용 API 토큰을 화면에 입력합니다. 현재 구현은 사이트 URL로 직접 Basic 인증하는 일반 Jira Cloud API 토큰용입니다. 스코프 토큰에만 의존하는 조직, Data Center 및 별도 OAuth는 이 버전에 포함하지 않습니다.
5. 사이트 권한을 허용하고 프로젝트/이슈 유형을 선택합니다. 동영상은 기본 미첨부이며, 직접 체크해야 전송됩니다. 등록 직전 목적지를 다시 확인합니다.
6. Jira 생성 후 영상만 실패하면 생성된 이슈 링크에서 실제 첨부 여부를 먼저 확인하고 같은 이슈에 첨부만 재시도합니다. 이 버튼은 해당 리포트 탭에서 유지됩니다. 프로젝트 자체에 별도 필수 필드가 있으면 이 MVP에서 해당 이슈를 생성하지 못할 수 있습니다.

## 데이터
- 사용자 클릭으로 시작한 탭만, 소리 없이 녹화합니다. 탭의 페이지 이동도 영상에 포함될 수 있습니다. 비밀번호와 이용자 데이터가 화면에 나오지 않게 하고, 보내기 전에 영상을 확인하세요.
- 브라우저 내부에 최근 영상 하나를 저장합니다(새 녹화를 완료하면 교체). 리포트에서 직접 삭제할 수 있습니다. 텍스트 초안은 브라우저 세션 동안만 저장합니다.
- URL 경로, 쿼리, 해시, 쿠키, 네트워크 본문, 자동 콘솔 수집은 하지 않습니다. 도메인 기재도 기본 꺼짐입니다.
- API 토큰은 저장/동기화/로깅하지 않습니다. 명시적으로 연결한 정확한 Atlassian 사이트에만 요청을 보냅니다. Jira 전송에는 프로젝트의 이슈 생성/첨부 권한이 필요합니다.
- 실제 계정 데이터, 팀 주소, 사내 스크린샷은 이 리포에 추가하지 않습니다.

## 검증
```sh
npm test
npm run check
python3 -m http.server 8080 --bind 127.0.0.1
```
가짜 데이터만 있는 `http://127.0.0.1:8080/extension/demo.html`에서 확장으로 녹화를 확인하세요. 위 서버는 샘플 페이지용입니다. 토큰이나 실서비스에 연결하기 전 로컬 녹화와 내보내기부터 확인하세요.

참고: [Chrome 탭 녹화](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture), [Jira Cloud 이슈](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [Jira Cloud 첨부](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-attachments/).
