## 1. 형식과 fixture

- [x] 1.1 `fixtures/jira-setup-handoff/`에 fixture를 손으로 작성한다.
  - 만들기: 범위 포함 토큰, 일반 토큰, 토큰 뺌
  - 읽기: 정상, 만료, 버전 다름, 잘못된 site, 잘못된 base, 모르는 값 무시
- [x] 1.2 `extension/handoff.js`에 `buildSetupLink`, `parseSetupLink`를 만들고 `tests/handoff.test.js`로 fixture를 돌린다.

## 2. 확장 UI

- [x] 2.1 `qrcode-generator` 2.0.4를 `extension/vendor/qrcode.js`로 넣고 라이선스 주석을 남긴다.
- [x] 2.2 01 칸에 다음을 추가한다.
  - **폰으로 설정 보내기** 버튼 (연결된 때만 누를 수 있음)
  - **토큰 포함** 체크 (기본 켬)
  - QR 영역과 닫기 버튼
  - 60초 자동 숨김
  - 연결이 바뀌면 지우기
- [x] 2.3 버전을 올린다.

## 3. 문서와 확인

- [x] 3.1 `docs/guides/jira-api-token.md` 모바일 절에 "PC에서 QR로 설정 넘기기"와 보안 경고를 넣는다.
- [ ] 3.2 Chrome에서 QR을 띄운다. 폰 기본 카메라로 찍어서 `bugclip://setup?...` 주소가 읽히는지 확인한다. 앱이 아직 없어서 주소 미리보기까지만 확인한다.
