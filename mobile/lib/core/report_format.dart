// 플랫폼 공통 리포트 형식 (spec: bug-report-format).
// extension/report-format.js 와 1:1로 대응하며 fixtures/report-format/ 으로 검사한다.

const int titleMax = 150;
const String missingActual = '실제 결과를 적어 주세요.';

const List<List<String>> _order = [
  ['steps', '재현 단계'],
  ['actual', '실제 결과'],
  ['expected', '기대 결과'],
  ['error', '오류 메모'],
  ['element', '찍은 요소'],
  ['page', '페이지 출처'],
  ['network', '네트워크 상태'],
  ['environment', '테스트 환경'],
];

const Map<String, String> _extensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

String _clean(Object? value) => (value ?? '').toString().replaceAll(RegExp(r'\r\n?'), '\n').trim();

String _cut(String value, int max) => String.fromCharCodes(value.runes.take(max));

String safePage(Object? value) {
  final uri = Uri.tryParse((value ?? '').toString());
  if (uri == null || !(uri.scheme == 'https' || uri.scheme == 'http') || uri.host.isEmpty)
    return '';
  return uri.origin;
}

String? validate(Map<String, String?> input) =>
    _clean(input['actual']).isNotEmpty ? null : missingActual;

String titleOf(Map<String, String?> input) {
  final own = _clean(input['title']).split('\n').first.trim();
  final fallback = _clean(input['actual'])
      .split('\n')
      .map((x) => x.trim())
      .firstWhere((x) => x.isNotEmpty, orElse: () => '');
  return _cut(own.isNotEmpty ? own : fallback, titleMax);
}

class Report {
  Report(this.title, this.sections, this.footer);
  final String title;
  final List<List<String>> sections;
  final String footer;
}

Report buildReport(Map<String, String?> input, {required String platform}) {
  final values = {...input, 'page': safePage(input['page'])};
  final sections = <List<String>>[
    for (final entry in _order)
      if (_clean(values[entry[0]]).isNotEmpty) [entry[1], _clean(values[entry[0]])],
  ];
  return Report(titleOf(input), sections, 'BugClip · $platform');
}

Map<String, Object?> toAdf(Report report) {
  Map<String, Object?> text(String v) => {'type': 'text', 'text': v};
  Map<String, Object?> paragraph(String v) => {
    'type': 'paragraph',
    'content': v.isEmpty ? <Object?>[] : [text(v)],
  };
  return {
    'type': 'doc',
    'version': 1,
    'content': [
      for (final s in report.sections) ...[
        {
          'type': 'heading',
          'attrs': {'level': 3},
          'content': [text(s[0])],
        },
        ...s[1].split('\n').map(paragraph),
      ],
      paragraph(report.footer),
    ],
  };
}

String toMarkdown(Report report) {
  final lines = ['# ${report.title.isEmpty ? '버그 리포트' : report.title}'];
  for (final s in report.sections) {
    lines
      ..add('')
      ..add('## ${s[0]}')
      ..add('')
      ..add(s[1]);
  }
  return '${lines.join('\n')}\n';
}

String attachmentName(int index, String mimeType) {
  final ext = _extensions[mimeType.split(';').first.trim().toLowerCase()];
  if (ext == null || index < 1) throw const FormatException('지원하지 않는 파일 형식이에요.');
  return 'bugclip-$index.$ext';
}

/// "BugClip Android 0.6.0 · Xiaomi 23078PND5G · Android 14 · 1080×2400"
String describeEnvironment({
  required String platform,
  required String appVersion,
  required String model,
  required String os,
  int? width,
  int? height,
}) {
  final size = (width ?? 0) > 0 && (height ?? 0) > 0 ? '$width×$height' : '';
  return [
    'BugClip $platform $appVersion',
    model.trim().isEmpty ? '기기 정보 없음' : model.trim(),
    os.trim(),
    size,
  ].where((x) => x.isNotEmpty).join(' · ');
}
