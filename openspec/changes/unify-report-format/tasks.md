# Tasks

## 1. 공용 예제(기준) 작성

- [x] 1.1 `fixtures/report-format/`에 design §2의 경우마다 JSON 예제를 쓴다(제목 자동, 150자 코드 포인트 자르기, 첫 줄 공백, 섹션 순서와 빈 섹션 제외, 마크업 입력, 여러 줄과 빈 줄, 환경 포함과 미포함, 출처 축소). 각 예제에 `expected.title/sections/adf/markdown`을 사람이 직접 적는다. 확인: `node -e`로 모든 파일이 JSON으로 파싱된다.
- [x] 1.2 `fixtures/report-format/attachment-names.json`을 만든다(jpg, png, webp, webm, mp4, mov와 순번 1·2). 확인: 파싱되고 spec의 두 시나리오가 들어 있다.

## 2. 형식 모듈

- [x] 2.1 `extension/report-format.js`에 `buildReport`, `toAdf`, `toMarkdown`, `validate`, `attachmentName`, `describeEnvironment`를 design §1·§3대로 구현한다. 확인: `tests/report-format.test.js`가 `fixtures/report-format/*.json` 전부를 돌려 통과한다.
- [x] 2.2 `describeEnvironment`가 `userAgentData` 있음, 없음(UA 문자열), 둘 다 실패인 경우를 처리한다. 확인: 세 경우의 단위 테스트가 통과한다.

## 3. Jira 전송 연결

- [x] 3.1 `extension/jira.js`에서 `report`와 `adf`를 없애고, `create({project,type,parent,title,description})`와 `attach(key, blob, name)`으로 바꾼다. 확인: `tests/jira.test.js`를 고쳐 create 본문의 ADF와 첨부 multipart 파일 이름 `bugclip-1.webm`을 검증하고 통과한다.
- [x] 3.2 첨부 재시도가 처음과 같은 파일 이름을 쓰도록 한다. 확인: 재시도 경로 테스트, 또는 수동 확인 7.2.

## 4. 리포트 화면

- [ ] 4.1 `report.js`의 `quickTitle`과 Markdown 생성을 `buildReport`/`toMarkdown`으로 바꾸고, 전송과 저장 전에 `validate`를 적용한다(실패하면 안내를 띄우고 실제 결과에 focus). 확인: 수동 확인 7.1의 제목 없음, 실제 결과 없음 시나리오.
- [ ] 4.2 `report.html`의 제목 `maxlength`를 150으로 바꾸고 placeholder를 "비우면 실제 결과 첫 줄"로 안내한다. **테스트 환경 포함** 체크(기본 켬)와 실제 값 표시를 추가한다. 확인: 화면에서 값이 보이고, 체크를 끄면 미리보기와 Markdown에서 섹션이 빠진다.
- [ ] 4.3 Jira 미리보기 영역을 추가한다(제목, 섹션, 첨부 파일 이름, `textContent`만 사용). 입력·체크가 바뀔 때마다 다시 그린다. 확인: 실제 결과에 "멈춤"을 적고 첨부를 켜면 제목 "멈춤", 섹션, `bugclip-1.webm`이 보인다.
- [ ] 4.4 내려받기 파일 이름을 `attachmentName(1, type)`으로 바꾼다. 확인: 스크린샷 리포트에서 `bugclip-1.jpg`로 저장된다.

## 5. 버전과 정적 검사

- [x] 5.1 `manifest.json`과 `package.json`의 버전을 0.4.0으로 올린다. 확인: 환경 문자열에 0.4.0이 나온다.
- [x] 5.2 확인: bash에서 `for f in extension/*.js; do node --check "$f"; done`와 `npm test`가 모두 통과한다.

## 6. 스펙 검증

- [x] 6.1 확인: `openspec validate unify-report-format --strict`가 통과한다.

## 7. 통합 확인(실제 Jira)

- [ ] 7.1 확장을 다시 불러온 뒤 녹화 리포트, 스크린샷 리포트, 한 줄 제보에서 각각 제목을 비우고 실제 결과만 적어 Markdown 저장과 Jira 전송을 한다. 확인: 세 경우 모두 제목이 자동으로 정해지고 Markdown 내용이 미리보기와 같다.
- [ ] 7.2 Atlassian MCP로 7.1에서 만든 티켓을 조회한다. 확인: 제목, 섹션 heading 순서, 마지막 "BugClip · 웹" 문단, 첨부 이름 `bugclip-1.webm`/`bugclip-1.jpg`가 spec과 같다. 확인한 테스트 티켓은 사용자 확인을 받은 뒤 정리한다.

## Workflow follow-up

- 사용자 리뷰 후 `openspec archive unify-report-format`으로 메인 스펙(`bug-report-format` 신규, `web-bug-report`·`jira-delivery` 갱신)에 반영한다.
- 다음 변경 `flutter-mobile-app`에서 같은 `fixtures/report-format/`을 Dart 테스트로 돌린다.
