// Kept self-contained: Chrome copies this function into the selected tab's isolated world.
export function networkSnapshot(since) {
  const entries = performance.getEntriesByType('resource').filter(entry =>
    ['fetch', 'xmlhttprequest'].includes(entry.initiatorType) &&
    performance.timeOrigin + entry.startTime >= since
  );
  const counts = {observed: entries.length, clientErrors:0, serverErrors:0, unknown:0};
  for (const entry of entries) {
    const code = entry.responseStatus;
    if (code >= 400 && code < 500) counts.clientErrors++;
    else if (code >= 500 && code < 600) counts.serverErrors++;
    else if (!Number.isInteger(code) || code < 100) counts.unknown++;
  }
  const effective = navigator.connection?.effectiveType;
  return {
    online:navigator.onLine,
    effective:['slow-2g','2g','3g','4g'].includes(effective)?effective:null,
    ...counts
  };
}
export function describeNetwork(n) {
  if (!n) return '';
  return [
    '브라우저 연결 신호: '+(n.online?'온라인':'오프라인') +(n.effective?' · 속도 등급 '+n.effective:''),
    '이 페이지에서 관측한 Fetch/XHR: '+n.observed+'건',
    'HTTP 4xx: '+n.clientErrors+'건 / 5xx: '+n.serverErrors+'건 / 상태 확인 불가: '+n.unknown+'건',
    '브라우저가 제공한 요약입니다. 서버 접속 여부나 모든 요청을 보장하지 않습니다.'
  ].join('\n');
}
