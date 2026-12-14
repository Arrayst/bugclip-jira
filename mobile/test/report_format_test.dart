import 'package:bugclip/core/report_format.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fixtures.dart';

Map<String, String?> _input(Map raw) => raw.map((k, v) => MapEntry('$k', v as String?));

void main() {
  final cases = fixtureFiles(
    'report-format',
    (f) => f.endsWith('.json') && f != 'attachment-names.json',
  );
  test('fixture set is not empty', () => expect(cases.length, greaterThanOrEqualTo(6)));
  for (final file in cases) {
    test('shared fixture: $file', () {
      final fx = readFixture('report-format', file) as Map;
      final input = _input(fx['input'] as Map);
      final expected = fx['expected'] as Map;
      final report = buildReport(input, platform: fx['platform'] as String);
      expect(validate(input), expected['error']);
      expect(report.title, expected['title']);
      expect(report.sections, expected['sections']);
      expect(toAdf(report), expected['adf']);
      expect(toMarkdown(report), expected['markdown']);
    });
  }
  test('shared fixture: attachment names', () {
    for (final row in readFixture('report-format', 'attachment-names.json') as List) {
      expect(attachmentName(row[0] as int, row[1] as String), row[2]);
    }
    expect(() => attachmentName(1, 'text/html'), throwsFormatException);
    expect(() => attachmentName(0, 'image/png'), throwsFormatException);
  });
  test('app environment line', () {
    expect(
      describeEnvironment(
        platform: 'Android',
        appVersion: '0.6.0',
        model: 'Xiaomi 2201123G',
        os: 'Android 14',
        width: 1080,
        height: 2400,
      ),
      'BugClip Android 0.6.0 · Xiaomi 2201123G · Android 14 · 1080×2400',
    );
  });
}
