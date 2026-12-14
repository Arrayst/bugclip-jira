import 'package:bugclip/core/handoff.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fixtures.dart';

void main() {
  final parse = readFixture('jira-setup-handoff', 'parse-cases.json') as Map;
  for (final c in parse['cases'] as List) {
    test('fixture: 읽기 ${c['name']}', () {
      final r = parseSetupLink(c['link'] as String, now: c['now'] as int);
      final expected = c['expected'] as Map;
      if (expected.containsKey('error')) {
        expect(r.error, expected['error']);
        expect(r.value, isNull);
      } else {
        expect(r.value!.toJson(), expected['value']);
      }
    });
  }
  for (final f in fixtureFiles('jira-setup-handoff', (f) => f.startsWith('build-'))) {
    final fx = readFixture('jira-setup-handoff', f) as Map;
    test('fixture: 확장이 만든 주소를 앱이 읽음 (${fx['name']})', () {
      final r = parseSetupLink(fx['expected'] as String, now: fx['now'] as int);
      expect(r.value!.site, ((fx['input'] as Map)['config'] as Map)['site']);
    });
  }
}
