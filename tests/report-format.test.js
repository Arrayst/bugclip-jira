import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {buildReport, toAdf, toMarkdown, validate, attachmentName, describeEnvironment, titleOf} from '../extension/report-format.js';

const dir = new URL('../fixtures/report-format/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const cases = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'attachment-names.json');

test('fixture set is not empty', () => assert(cases.length >= 6));
for (const file of cases) {
  test('shared fixture: ' + file, () => {
    const {platform, input, expected} = read(file);
    const report = buildReport(input, {platform});
    assert.equal(validate(input), expected.error);
    assert.equal(report.title, expected.title);
    assert.deepEqual(report.sections, expected.sections);
    assert.deepEqual(toAdf(report), expected.adf);
    assert.equal(toMarkdown(report), expected.markdown);
  });
}
test('shared fixture: attachment names', () => {
  for (const [index, mime, name] of read('attachment-names.json')) assert.equal(attachmentName(index, mime), name);
  assert.throws(() => attachmentName(1, 'text/html'));
  assert.throws(() => attachmentName(0, 'image/png'));
});
test('typed title wins over actual and keeps only its first line', () => {
  assert.equal(titleOf({title: '직접 쓴 제목', actual: '다른 내용'}), '직접 쓴 제목');
});

test('environment from userAgentData', () => {
  assert.equal(describeEnvironment({appVersion: '0.4.0', screen: {width: 1920, height: 1080},
    userAgentData: {platform: 'Windows', brands: [{brand: 'Not_A Brand', version: '8'}, {brand: 'Chromium', version: '131'}, {brand: 'Google Chrome', version: '131'}]}}),
  'BugClip 웹 0.4.0 · Chrome 131 · Windows · 1920×1080');
});
test('environment from user agent string', () => {
  assert.equal(describeEnvironment({appVersion: '0.4.0', screen: {width: 2560, height: 1440},
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'}),
  'BugClip 웹 0.4.0 · Chrome 130 · macOS · 2560×1440');
});
test('environment without browser information', () => {
  assert.equal(describeEnvironment({appVersion: '0.4.0', userAgent: '', screen: {}}), 'BugClip 웹 0.4.0 · 브라우저 정보 없음');
});

test('recording prefers MP4 for Jira playback and falls back to WebM',async()=>{
  const {pickVideoType,attachmentName}=await import('../extension/report-format.js');
  const mp4=pickVideoType(t=>t.startsWith('video/mp4'));
  assert.equal(mp4.blob,'video/mp4');assert.equal(attachmentName(1,mp4.blob),'bugclip-1.mp4');
  const webm=pickVideoType(t=>t==='video/webm');
  assert.deepEqual(webm,{recorder:'video/webm',blob:'video/webm'});
  assert.equal(pickVideoType(()=>{throw new Error('x');}).blob,'video/webm');
});
