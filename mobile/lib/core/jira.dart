// Jira Cloud 연결 규칙 (spec: jira-connection, jira-delivery).
// extension/jira.js 와 1:1로 대응하며 fixtures/jira-connection/ 으로 검사한다.
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import 'report_format.dart';

const authHint = '이메일과 API 토큰을 확인해 주세요. 범위 포함 토큰이면 read:jira-work, write:jira-work가 있어야 해요.';
const recentMax = 5;
final _gateway = RegExp(
  r'^https://api\.atlassian\.com/ex/jira/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
);
final _host = RegExp(r'^[a-z0-9-]+\.atlassian\.net$');
final _key = RegExp(r'^[A-Z][A-Z0-9_]*-\d{1,12}$');

class JiraException implements Exception {
  JiraException(this.message, [this.status]);
  final String message;
  final int? status;
  @override
  String toString() => message;
}

String site(String value) {
  final u = Uri.tryParse(value.trim());
  final ok =
      u != null &&
      u.scheme == 'https' &&
      _host.hasMatch(u.host) &&
      !u.hasPort &&
      u.userInfo.isEmpty &&
      (u.path.isEmpty || u.path == '/') &&
      !u.hasQuery &&
      !u.hasFragment;
  if (!ok) throw JiraException('https://팀이름.atlassian.net 형식으로 입력해 주세요.');
  return 'https://${u.host}';
}

String base(String value) {
  final v = value.trim();
  return _gateway.hasMatch(v) ? v : site(v);
}

String gatewayBase(Object? tenantInfo) {
  final id = tenantInfo is Map ? (tenantInfo['cloudId'] ?? '').toString().toLowerCase() : '';
  final url = 'https://api.atlassian.com/ex/jira/${Uri.encodeComponent(id)}';
  return _gateway.hasMatch(url) ? url : '';
}

String issueKey(Object? value) {
  final key = (value ?? '').toString().trim().toUpperCase();
  if (!_key.hasMatch(key)) throw JiraException('상위 티켓 키를 입력해 주세요. 예: PROJ-123');
  return key;
}

class Choice {
  const Choice(this.key, this.label, [this.project = '']);
  final String key;
  final String label;
  final String project;
  Map<String, String> toJson() => {'key': key, 'label': label, 'project': project};
  static Choice fromJson(Map<String, dynamic> j) =>
      Choice('${j['key']}', '${j['label'] ?? j['key']}', '${j['project'] ?? ''}');
}

List<Choice> parentCandidates(List<dynamic>? issues) {
  final rows = <({Map i, int n, num level})>[];
  var n = 0;
  for (final raw in issues ?? const []) {
    if (raw is! Map) continue;
    final type = (raw['fields'] as Map?)?['issuetype'] as Map?;
    if (type == null || type['subtask'] == true) {
      n++;
      continue;
    }
    rows.add((i: raw, n: n++, level: num.tryParse('${type['hierarchyLevel']}') ?? 0));
  }
  rows.sort((a, b) => b.level != a.level ? b.level.compareTo(a.level) : a.n.compareTo(b.n));
  return [
    for (final r in rows)
      Choice(
        issueKey(r.i['key']),
        [
          issueKey(r.i['key']),
          '${(r.i['fields']['issuetype'] as Map)['name'] ?? ''}'.trim(),
          '${r.i['fields']['summary'] ?? ''}'.trim(),
        ].join(' · '),
      ),
  ];
}

List<Choice> rememberRecent(List<Choice>? list, Choice item) {
  final key = issueKey(item.key);
  final label = String.fromCharCodes(item.label.runes.take(300));
  return [
    Choice(key, label, item.project),
    ...(list ?? const <Choice>[]).where((x) => x.key != key),
  ].take(recentMax).toList();
}

({List<Choice> recent, List<Choice> rest}) withRecent(
  List<Choice> candidates,
  List<Choice>? recent,
  String project,
) {
  final mine = (recent ?? const <Choice>[]).where((x) => x.project == project).toList();
  final keys = mine.map((x) => x.key).toSet();
  return (
    recent: [for (final x in mine) Choice(x.key, x.label)],
    rest: candidates.where((c) => !keys.contains(c.key)).toList(),
  );
}

class JiraConfig {
  const JiraConfig({required this.site, required this.email, required this.token, this.base = ''});
  final String site;
  final String email;
  final String token;
  final String base;
  JiraConfig withBase(String b) => JiraConfig(site: site, email: email, token: token, base: b);
}

class ParentInfo {
  const ParentInfo(this.key, this.summary, this.project);
  final String key;
  final String summary;
  final String project;
}

const _messages = {
  400: 'Jira 필수 필드 또는 입력값을 확인해 주세요.',
  401: '이메일과 API 토큰을 확인해 주세요.',
  403: '프로젝트 또는 첨부 권한이 없습니다.',
  413: 'Jira 첨부 크기 제한을 초과했습니다.',
  429: 'Jira 요청 제한에 걸렸습니다. 잠시 후 다시 시도해 주세요.',
};

class JiraClient {
  JiraClient(JiraConfig config, this._http)
    : origin = config.base.isNotEmpty ? base(config.base) : site(config.site),
      _auth = 'Basic ${base64Encode(utf8.encode('${config.email.trim()}:${config.token}'))}';

  final String origin;
  final String _auth;
  final http.Client _http;

  Future<dynamic> _send(http.BaseRequest req) async {
    req.followRedirects = false;
    req.headers['Accept'] = 'application/json';
    req.headers['Authorization'] = _auth;
    final res = await http.Response.fromStream(
      await _http.send(req).timeout(const Duration(seconds: 45)),
    );
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw JiraException(
        _messages[res.statusCode] ?? 'Jira 요청 실패 (${res.statusCode})',
        res.statusCode,
      );
    }
    return jsonDecode(utf8.decode(res.bodyBytes));
  }

  Uri _url(String path) => Uri.parse('$origin/rest/api/3/$path');
  Future<dynamic> _get(String path) => _send(http.Request('GET', _url(path)));

  Future<List<dynamic>> _list(String path, String key) async {
    final out = <dynamic>[];
    var start = 0;
    for (var page = 0; page < 30; page++) {
      final r = await _get('$path?startAt=$start&maxResults=50') as Map;
      final batch = (r[key] ?? r['values'] ?? const []) as List;
      out.addAll(batch);
      start += batch.length;
      final total = r['total'];
      if (batch.isEmpty || r['isLast'] == true || (total is num && start >= total)) break;
    }
    return out;
  }

  Future<dynamic> me() => _get('myself');
  Future<List<dynamic>> projects() => _list('project/search', 'values');
  Future<List<dynamic>> types(String project) =>
      _list('issue/createmeta/${Uri.encodeComponent(project)}/issuetypes', 'issueTypes');

  Future<ParentInfo> parent(String input) async {
    final key = issueKey(input);
    final res =
        await _get('issue/${Uri.encodeComponent(key)}?fields=summary,project,issuetype') as Map;
    final fields = res['fields'] as Map?;
    final projectId = (fields?['project'] as Map?)?['id'];
    if (projectId == null || (fields?['issuetype'] as Map?)?['subtask'] != false) {
      throw JiraException('이미 하위 작업인 티켓은 상위로 선택할 수 없어요.');
    }
    return ParentInfo(issueKey(res['key']), '${fields!['summary'] ?? ''}', '$projectId');
  }

  Future<List<Choice>> parents(String project) async {
    if (!RegExp(r'^\d+$').hasMatch(project)) throw JiraException('프로젝트를 다시 골라 주세요.');
    final q = Uri(
      queryParameters: {
        'jql':
            'project = $project AND statusCategory != Done AND issuetype not in subTaskIssueTypes() ORDER BY updated DESC',
        'fields': 'summary,issuetype',
        'maxResults': '50',
      },
    ).query;
    final r = await _get('search/jql?$q') as Map;
    return parentCandidates(r['issues'] as List?);
  }

  Future<String> create({
    required String project,
    required String type,
    required String title,
    required Map<String, Object?> description,
    String? parent,
  }) async {
    final req = http.Request('POST', _url('issue'))
      ..headers['Content-Type'] = 'application/json'
      ..body = jsonEncode({
        'fields': {
          'project': {'id': project},
          'issuetype': {'id': type},
          'summary': title,
          'description': description,
          if (parent != null && parent.isNotEmpty) 'parent': {'key': issueKey(parent)},
        },
      });
    final r = await _send(req) as Map;
    final key = '${r['key'] ?? ''}';
    if (!RegExp(r'^[A-Z][A-Z0-9_]*-\d+$').hasMatch(key)) {
      throw JiraException('Jira에서 정상 이슈 키를 받지 못했어요.');
    }
    return key;
  }

  Future<void> attach(String key, Uint8List bytes, String mimeType, {String? name}) async {
    final fileName = name ?? attachmentName(1, mimeType);
    final req = http.MultipartRequest('POST', _url('issue/${Uri.encodeComponent(key)}/attachments'))
      ..headers['X-Atlassian-Token'] = 'no-check'
      ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: fileName));
    await _send(req);
  }
}

class Connection {
  Connection(this.base, this.client, this.projects);
  final String base;
  final JiraClient client;
  final List<dynamic> projects;
}

Future<Connection> connect(JiraConfig config, http.Client httpClient) async {
  final origin = site(config.site);
  Future<Connection> attempt(String b) async {
    final client = JiraClient(config.withBase(b), httpClient);
    return Connection(b, client, await client.projects());
  }

  // 범위 포함 토큰은 사이트 주소에서 익명으로 처리되어 빈 프로젝트 목록(200)이 올 수 있다.
  // 계정 확인(/myself)은 익명이면 401이므로 그것으로 판별한다.
  try {
    await JiraClient(config.withBase(origin), httpClient).me();
    return await attempt(origin);
  } on JiraException catch (e) {
    if (e.status != 401) rethrow;
  }
  Object? info;
  try {
    final req = http.Request('GET', Uri.parse('$origin/_edge/tenant_info'))
      ..followRedirects = false
      ..headers['Accept'] = 'application/json';
    final res = await http.Response.fromStream(
      await httpClient.send(req).timeout(const Duration(seconds: 15)),
    );
    info = res.statusCode == 200 ? jsonDecode(utf8.decode(res.bodyBytes)) : null;
  } catch (_) {
    info = null;
  }
  final gateway = gatewayBase(info);
  if (gateway.isEmpty) throw JiraException(authHint, 401);
  try {
    return await attempt(gateway);
  } on JiraException catch (e) {
    if (e.status == 401) throw JiraException(authHint, 401);
    rethrow;
  }
}
