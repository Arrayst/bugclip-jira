## ADDED Requirements

### Requirement: Jira에서 바로 재생되는 녹화 형식
탭 녹화는 브라우저가 지원하면 MP4(H.264)로 저장해야 한다(SHALL). Jira 웹 미리보기에서 바로 재생되게 하기 위해서다. MP4를 지원하지 않는 브라우저에서만 WebM으로 저장해야 한다(SHALL). 첨부 파일 이름의 확장자는 실제 형식을 따라야 한다(SHALL).

#### Scenario: MP4 지원 브라우저
- **WHEN** MP4 녹화를 지원하는 Chrome에서 탭을 녹화하고 Jira로 보낸다
- **THEN** 첨부 파일은 `bugclip-1.mp4`이고 Jira 이슈 화면에서 바로 재생된다

#### Scenario: MP4 미지원 브라우저
- **WHEN** MP4 녹화를 지원하지 않는 브라우저에서 녹화한다
- **THEN** 첨부 파일은 `bugclip-1.webm`이다
