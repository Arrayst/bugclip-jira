// Platform-neutral bug report format (spec: bug-report-format).
// Pure functions only: no DOM, storage or network. Mirrored by the Flutter app and checked
// against the shared fixtures in fixtures/report-format/.
export const TITLE_MAX = 150;
export const MISSING_ACTUAL = '실제 결과를 적어 주세요.';
const ORDER = [['steps', '재현 단계'], ['actual', '실제 결과'], ['expected', '기대 결과'], ['error', '오류 메모'],
  ['element', '찍은 요소'], ['page', '페이지 출처'], ['network', '네트워크 상태'], ['environment', '테스트 환경']];
const EXTENSIONS = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'video/webm': 'webm', 'video/mp4': 'mp4', 'video/quicktime': 'mov'};

const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').trim();
const cut = (value, max) => Array.from(value).slice(0, max).join('');

export function safePage(value) {
  try { const u = new URL(String(value ?? '')); return ['https:', 'http:'].includes(u.protocol) ? u.origin : ''; }
  catch { return ''; }
}
export function validate(input) {
  return clean(input?.actual) ? null : MISSING_ACTUAL;
}
export function titleOf(input) {
  const own = clean(input?.title).split('\n')[0].trim();
  const fallback = clean(input?.actual).split('\n').map(x => x.trim()).find(Boolean) ?? '';
  return cut(own || fallback, TITLE_MAX);
}
export function buildReport(input, {platform}) {
  const values = {...input, page: safePage(input?.page)};
  return {
    title: titleOf(input),
    sections: ORDER.map(([key, name]) => [name, clean(values[key])]).filter(([, body]) => body),
    footer: 'BugClip · ' + platform
  };
}
export function toAdf({sections, footer}) {
  const text = value => ({type: 'text', text: value});
  const paragraph = value => ({type: 'paragraph', content: value ? [text(value)] : []});
  return {type: 'doc', version: 1, content: [
    ...sections.flatMap(([name, body]) => [
      {type: 'heading', attrs: {level: 3}, content: [text(name)]},
      ...body.split('\n').map(paragraph)
    ]),
    paragraph(footer)
  ]};
}
export function toMarkdown({title, sections}) {
  return ['# ' + (title || '버그 리포트'), ...sections.flatMap(([name, body]) => ['', '## ' + name, '', body])].join('\n') + '\n';
}
// Jira 웹 미리보기는 WebM을 재생하지 못하므로 MP4(H.264)를 먼저 고른다.
const VIDEO_CANDIDATES=['video/mp4;codecs=avc1.42E01E','video/mp4;codecs=avc1','video/mp4','video/webm'];
export function pickVideoType(isSupported) {
  const recorder=VIDEO_CANDIDATES.find(t=>{try{return isSupported(t);}catch{return false;}})??'video/webm';
  return {recorder,blob:recorder.split(';')[0]};
}
export function attachmentName(index, mimeType) {
  const ext = EXTENSIONS[String(mimeType ?? '').split(';')[0].trim().toLowerCase()];
  if (!ext || !Number.isInteger(index) || index < 1) throw new Error('지원하지 않는 파일 형식이에요.');
  return `bugclip-${index}.${ext}`;
}
// Web environment line: "BugClip 웹 <ver> · <browser> <major> · <os> · <w>×<h>".
export function describeEnvironment({appVersion, userAgentData, userAgent, screen}) {
  let browser = '', os = '';
  const brand = userAgentData?.brands?.find(b => /Chrome|Edge|Opera|Whale|Brave/i.test(b.brand) && !/Not.?A.?Brand|Chromium/i.test(b.brand))
    ?? userAgentData?.brands?.find(b => /Chromium/i.test(b.brand));
  if (brand) browser = brand.brand.replace(/^Google /, '') + ' ' + String(brand.version).split('.')[0];
  if (userAgentData?.platform) os = userAgentData.platform;
  if (!browser) { const m = /(Edg|Chrome)\/(\d+)/.exec(userAgent ?? ''); if (m) browser = (m[1] === 'Edg' ? 'Edge' : 'Chrome') + ' ' + m[2]; }
  if (!os) os = [['Windows', /Windows/], ['macOS', /Mac OS X/], ['ChromeOS', /CrOS/], ['Android', /Android/], ['Linux', /Linux/]]
    .find(([, re]) => re.test(userAgent ?? ''))?.[0] ?? '';
  const size = screen?.width && screen?.height ? `${screen.width}×${screen.height}` : '';
  return ['BugClip 웹 ' + appVersion, browser || '브라우저 정보 없음', os, size].filter(Boolean).join(' · ');
}
