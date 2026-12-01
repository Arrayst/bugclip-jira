export function launcherOrigin(value) {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !u.hostname.includes('*') ? u.origin : '';
  } catch { return ''; }
}

export function launcherPattern(origin) {
  const valid = launcherOrigin(origin);
  if (!valid || valid !== origin) return '';
  const u = new URL(valid);
  // Chrome match patterns do not narrow ports; the script and worker also check the exact origin.
  return u.protocol + '//' + u.hostname + '/*';
}

export function launcherOrigins(values) {
  return [...new Set((Array.isArray(values) ? values : []).filter(v => typeof v === 'string' && launcherPattern(v)))];
}
