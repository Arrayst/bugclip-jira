# HTML 시안 피드백 도구

디자인 시안을 HTML로 보내면, 받는 사람이 **화면 위 요소를 클릭해 메모를 남기고 .md로 돌려주는** 도구입니다. 메모마다 상태 · 화면 폭 · 위치 · 선택자가 자동으로 붙어서, 받은 쪽이 어느 화면의 어느 요소인지 바로 찾을 수 있습니다.

## 들어 있는 파일

| 파일 | 내용 |
|---|---|
| `feedback.js` | 도구 본체 (외부 라이브러리 없음) |
| `feedback.css` | 도구 모양 |
| `example.html` | 붙인 예 — 브라우저로 열어 바로 써 볼 수 있음 |
| `README.md` | 이 문서 |

## 1. 붙이기

`feedback.js` · `feedback.css`를 화면 HTML 옆에 두고 두 줄을 넣습니다. 오른쪽 아래에 **[피드백]** 버튼이 생깁니다.

```html
<link rel="stylesheet" href="feedback.css">          <!-- <head> 안 -->
<script src="feedback.js" defer></script>            <!-- </body> 바로 위 -->
```

`feedback.js` 맨 위 `CONFIG`만 프로젝트에 맞게 바꿉니다.

| 항목 | 기본값 | 뜻 |
|---|---|---|
| `project` | `'design'` | 메모 저장 키와 내보내는 파일 이름 앞부분(영문 권장) |
| `titlePrefix` | `''` | 문서 제목(`<title>`)에서 지울 앞부분 — 예: `'서비스명 · '` |
| `stateSelect` | `'#state, #scenario'` | 화면 상태를 고르는 `<select>` |
| `skip` | `'#tool, .tool'` | 클릭해도 메모가 안 되는 검토용 영역 |

## 2. 메모를 정확하게 만드는 것 (선택)

`example.html`에 모두 들어 있습니다.

- **상태 고르기:** `<select id="state">`가 있으면 메모마다 그때 상태가 기록됩니다. 번호 핀도 그 상태에서만 보입니다.
- **주소로 상태 열기:** `?state=error` 또는 `#error`로 바로 열리게 만들면, 링크를 공유하거나 자동 검사할 때 편합니다.
- **요소 이름:** `data-fig="Button"` · `data-variant="Type=Primary"` · `data-cmp="주문 목록"`을 붙이면, 메모에 `div` 대신 이 이름이 찍힙니다. 메모 창에서 「글자 → 컴포넌트 → 영역」 단계로 범위도 고를 수 있습니다. Figma 컴포넌트 이름을 쓰면 대조가 쉽습니다.
- **검토용 틀 빼기:** 상태 목록처럼 화면 디자인이 아닌 부분에는 `class="tool"`을 줍니다.

## 3. 받는 사람 사용법 (시안과 같이 전달)

1. HTML을 크롬·엣지로 열고, 상태 목록에서 상태를 바꿔 봅니다.
2. **[피드백]** 또는 `F` 키 → 고칠 곳 클릭 → 메모 → **[저장]**(`⌘/Ctrl + Enter`). 화면 전체 의견은 **[화면 전체 메모]**에 남깁니다.
3. 저장한 메모는 화면에 번호 핀으로 보이고, 목록에서 수정·삭제할 수 있습니다.
4. 다 적으면 **[내보내기 (.md)]**(다운로드 폴더) 또는 **[복사]** 후 보냅니다.
5. `Esc` 또는 `F`로 끕니다. 켜져 있는 동안에는 클릭이 메모로 가므로, 화면을 조작하려면 먼저 끕니다.

> 메모는 **그 브라우저에만** 저장됩니다(파일마다 따로). 다른 PC나 시크릿 창에서는 보이지 않으니, 꼭 내보내거나 복사해서 보내 주세요.

내보낸 .md 예 (`example.html`에서 남긴 메모):

```md
# 피드백 · 주문 목록

- 화면 파일: `example.html`
- 내보낸 시각: 2026-11-18 16:12
- 메모 1개

## 1. Button "다시 시도"

- 상태: 불러오기 실패 (`error`) · 화면 폭 1280
- 컴포넌트: `Button` · Type=Primary
- 위치(x, y, 폭, 높이): 594, 195, 92, 40
- 선택자: `#screen > div:nth-of-type(1) > button:nth-of-type(1)`

> 버튼 글자를 더 크게
```

## 4. 보낼 때 — 파일 하나로 묶기 (선택)

받는 사람이 파일 하나만 열면 되게 하려면 `feedback.css` · `feedback.js`를 HTML 안에 넣습니다. 글꼴·이미지도 `data:` URI로 넣으면 인터넷 없이도 열립니다.

```js
// node inline.js 화면.html 결과.html
const fs = require('fs');
let s = fs.readFileSync(process.argv[2], 'utf8');
s = s.replace('<link rel="stylesheet" href="feedback.css">', () => `<style>${fs.readFileSync('feedback.css', 'utf8')}</style>`)
     .replace('<script src="feedback.js" defer></script>', () => `<script>${fs.readFileSync('feedback.js', 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`);
fs.writeFileSync(process.argv[3], s);
```

- 넣은 `<script>`는 `</body>` 바로 위에 있어야 합니다(화면이 다 그려진 뒤 버튼을 붙이기 때문).
- 스크립트 안의 `</script` 글자는 `<\/script`로 바꿔 넣습니다(위 코드가 처리함). 그대로 두면 브라우저가 거기서 스크립트가 끝난 것으로 읽습니다.
- 메모는 파일 경로별로 저장됩니다. 파일 이름이나 위치가 바뀌면 이전 메모가 보이지 않습니다.
- 보기만 할 공유용은 두 줄을 빼고 보냅니다.

## 5. 자동 검사 (선택)

puppeteer(`npm i puppeteer`)로 `?state=`를 하나씩 열어, 스크립트 오류 · 가로 넘침 · 잘린 글자 · 너무 작은 글자 · 금지 문구를 잡고 상태마다 캡처를 남기면 보내기 전에 빠진 곳을 줄일 수 있습니다.

검사를 통과했다고 눈 확인을 건너뛰지 않습니다. 새로 만든 부품은 요소 단위로 3배 확대 캡처(`element.screenshot`, `deviceScaleFactor: 3`)해서 겹침 · 여백 · 글자 모양을 직접 봅니다.

## 6. 받은 피드백 반영하기 (Claude Code와 함께 쓸 때)

1. 받은 .md를 그대로 붙여넣습니다. 상태 · 선택자 · 위치로 대상 요소를 찾아 고칩니다.
2. 지적을 구체적인 금지 항목으로 바꿔 프로젝트의 `DONT.md`에 쌓습니다. 예: 「상단 바 아래 큰 제목을 8px로 붙이지 않는다 — 24」. 다음 작업 전에 확인해 같은 지적이 반복되지 않게 합니다.
3. 고친 뒤 검사 → 묶기 → 캡처 확인 순서로 진행하고, 남은 문제는 숨기지 않고 같이 전달합니다.
4. 여러 방향을 비교할 때는 원본은 두고 시안 파일을 따로 만들어 캡처를 나란히 보여 줍니다.
