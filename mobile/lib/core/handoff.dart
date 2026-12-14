// PC 확장이 띄운 설정 QR(bugclip://setup?...)을 읽는다 (spec: jira-setup-handoff).
// extension/handoff.js 의 parseSetupLink 와 같고 fixtures/jira-setup-handoff/ 로 검사한다.
import 'jira.dart';

const setupPrefix = 'bugclip://setup?';
final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
const _errors = {
  'notSetup': 'BugClip 설정 QR이 아니에요.',
  'version': '지원하지 않는 QR 버전이에요. 앱을 업데이트해 주세요.',
  'invalid': '설정 값이 올바르지 않아요. PC에서 다시 띄워 주세요.',
  'expired': '만료된 QR이에요. PC에서 다시 띄워 주세요.',
};

class SetupValue {
  const SetupValue({
    required this.site,
    required this.email,
    required this.token,
    required this.base,
    required this.project,
    required this.parent,
    required this.exp,
  });
  final String site, email, token, base, project, parent;
  final int exp;
  Map<String, Object> toJson() => {
    'site': site,
    'email': email,
    'token': token,
    'base': base,
    'project': project,
    'parent': parent,
    'exp': exp,
  };
}

class SetupResult {
  const SetupResult.ok(SetupValue this.value) : error = null;
  const SetupResult.fail(String this.error) : value = null;
  final SetupValue? value;
  final String? error;
}

SetupResult parseSetupLink(String link, {required int now}) {
  final text = link.trim();
  if (!text.startsWith(setupPrefix)) return SetupResult.fail(_errors['notSetup']!);
  final Map<String, String> q;
  try {
    q = Uri.splitQueryString(text.substring(setupPrefix.length));
  } catch (_) {
    return SetupResult.fail(_errors['invalid']!);
  }
  if (q['v'] != '1') return SetupResult.fail(_errors['version']!);
  final exp = int.tryParse(q['exp'] ?? '');
  if (exp == null) return SetupResult.fail(_errors['invalid']!);
  if (exp * 1000 < now) return SetupResult.fail(_errors['expired']!);
  try {
    final origin = site(q['site'] ?? '');
    final email = (q['email'] ?? '').trim();
    if (!_email.hasMatch(email)) throw const FormatException();
    final linked = q.containsKey('base') ? base(q['base']!) : origin;
    final project = q['project'] ?? '';
    if (project.isNotEmpty && !RegExp(r'^\d+$').hasMatch(project)) throw const FormatException();
    final parent = (q['parent'] ?? '').isNotEmpty ? issueKey(q['parent']) : '';
    return SetupResult.ok(
      SetupValue(
        site: origin,
        email: email,
        token: q['token'] ?? '',
        base: linked,
        project: project,
        parent: parent,
        exp: exp,
      ),
    );
  } catch (_) {
    return SetupResult.fail(_errors['invalid']!);
  }
}
