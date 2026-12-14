// PC의 Jira 연결 설정을 폰 앱으로 넘기는 설정 주소(bugclip://setup?...)를 만들고 읽는다.
// 규칙은 fixtures/jira-setup-handoff/ 와 같아야 한다 (Flutter 앱도 같은 fixture를 쓴다).
import {site, base, issueKey} from './jira.js';

export const SETUP_PREFIX = 'bugclip://setup?';
export const SETUP_TTL_SECONDS = 600;
export const QR_VISIBLE_MS = 60000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ERRORS = {
  notSetup: 'BugClip 설정 QR이 아니에요.',
  version: '지원하지 않는 QR 버전이에요. 앱을 업데이트해 주세요.',
  invalid: '설정 값이 올바르지 않아요. PC에서 다시 띄워 주세요.',
  expired: '만료된 QR이에요. PC에서 다시 띄워 주세요.',
};

export function buildSetupLink(config, {project = '', parent = '', includeToken = true, now}) {
  const origin = site(config.site);
  const email = String(config.email ?? '').trim();
  if (!EMAIL.test(email)) throw new Error(ERRORS.invalid);
  const q = new URLSearchParams();
  q.set('v', '1');
  q.set('site', origin);
  q.set('email', email);
  if (includeToken && config.token) q.set('token', String(config.token));
  const linked = config.base ? base(config.base) : origin;
  if (linked !== origin) q.set('base', linked);
  if (/^\d+$/.test(String(project))) q.set('project', String(project));
  if (parent) q.set('parent', issueKey(parent));
  q.set('exp', String(Math.floor(now / 1000) + SETUP_TTL_SECONDS));
  return SETUP_PREFIX + q.toString();
}

export function parseSetupLink(link, {now}) {
  const text = String(link ?? '').trim();
  if (!text.startsWith(SETUP_PREFIX)) return {error: ERRORS.notSetup};
  const q = new URLSearchParams(text.slice(SETUP_PREFIX.length));
  if (q.get('v') !== '1') return {error: ERRORS.version};
  const exp = Number(q.get('exp'));
  if (!Number.isInteger(exp)) return {error: ERRORS.invalid};
  if (exp * 1000 < now) return {error: ERRORS.expired};
  try {
    const origin = site(q.get('site') ?? '');
    const email = (q.get('email') ?? '').trim();
    if (!EMAIL.test(email)) throw new Error();
    const linked = q.has('base') ? base(q.get('base')) : origin;
    const project = q.get('project') ?? '';
    if (project && !/^\d+$/.test(project)) throw new Error();
    const parent = q.get('parent') ? issueKey(q.get('parent')) : '';
    return {value: {site: origin, email, token: q.get('token') ?? '', base: linked, project, parent, exp}};
  } catch {
    return {error: ERRORS.invalid};
  }
}
