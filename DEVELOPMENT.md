# BugClip 개발하며 한 단계씩 테스트하기

크롬 웹 스토어에 올릴 필요가 없어요. `chrome://extensions`에서 `extension` 폴더를 한 번 로드한 뒤 **코드 수정 → BugClip 카드에서 새로고침 → 테스트 탭 다시 열기**를 반복하면 됩니다. 팝업이나 리포트 화면을 이미 열어뒀다면 확장을 새로고침한 뒤 그 화면도 다시 여세요.

## 단계별 확인

| 단계 | 어떻게 확인하나 | 어디를 보나 |
| --- | --- | --- |
| 1. 팝업 | 샘플 탭에서 Chrome 툴바의 BugClip을 열면 시작 버튼이 보여야 함 | `extension/manifest.json`, `popup.js` |
| 2. 녹화 | 녹화 시작 → 샘플의 **주문 확인** → BugClip을 다시 열면 **녹화 끝내고 버그 쓰기**가 보여야 함 | `worker.js`가 현재 탭 권한을 받아 녹화 문서를 준비하고, `recorder.js`가 탭 영상만 녹화 |
| 3. 저장과 재생 | 녹화를 끝내면 리포트에서 재생. WebM 저장도 가능 | `recorder.js` → `store.js`의 IndexedDB → `report.js` |
| 4. 버그 메모 | 제목/재현 단계/실제 결과를 작성하고 Markdown 저장. 네트워크나 Jira 없이 확인 가능 | `report.html`, `report.js`, `jira.js`의 보고서 변환 |
| 5. Jira | `npm test`로 가짜 Jira를 사용해 프로젝트 조회, 이슈 생성 요청, WebM 첨부 요청 확인 | `tests/jira.test.js`, `extension/jira.js` |

샘플 서버를 다시 켜야 하면 리포 루트에서:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory extension
```

Chrome에서 `http://127.0.0.1:8765/demo.html`을 열어요. **주문 확인**을 클릭하면 `DEMO_TIMEOUT`이 재현됩니다. 실제 업무 데이터가 아닙니다.

## 첫 테스트에서 발견한 점

맥 Chrome에서 첫 녹화 때 시작 팝업은 닫혔지만, 다시 열면 종료 버튼이 나오지 않았습니다. 확장 카드의 **오류**에서 녹화용 offscreen 문서가 `chrome.storage`를 직접 읽다가 실패한다는 것을 확인했습니다. 녹화 문서는 상태를 메시지로 전달하고, 저장소와 툴바 표시는 서비스 워커가 처리하도록 분리했습니다. 팝업은 녹화 문서에 현재 녹화 여부를 물어봅니다. 수정 뒤 샘플 탭의 시작 → 정지 → 5초 영상 미리보기 → 재생을 맥 Chrome에서 확인했습니다. 회사 Jira에는 연결하거나 쓰지 않았습니다.

팝업이 안 뜨면 Chrome의 퍼즐 아이콘에서 BugClip을 열고, 오류가 있으면 `chrome://extensions`의 BugClip 카드에서 **오류**와 **서비스 워커**를 보세요. 색상이나 버튼 문구처럼 작은 변경부터 저장하고 다시 로드해 보는 게 가장 쉬운 첫 실습입니다.
