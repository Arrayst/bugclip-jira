// BugClip 앱의 한 화면 흐름: 01 보낼 곳 → 02 첨부 → 03 내용 → 맨 아래 보내기.
import 'dart:async';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:app_links/app_links.dart';
import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/handoff.dart';
import '../core/jira.dart';
import '../core/media.dart';
import '../core/report_format.dart';
import 'platform.dart';
import 'scan_page.dart';
import 'store.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final _http = http.Client();
  final _site = TextEditingController();
  final _email = TextEditingController();
  final _token = TextEditingController();
  final _title = TextEditingController();
  final _steps = TextEditingController();
  final _actual = TextEditingController();
  final _expected = TextEditingController();
  final _error = TextEditingController();
  final _parentKey = TextEditingController();
  final _actualFocus = FocusNode();
  StreamSubscription<String>? _shareSub;
  StreamSubscription<Uri>? _linkSub;

  Saved _saved = Saved();
  bool _remember = false;
  JiraClient? _api;
  String _connectedSite = '';
  List<Map> _projects = [];
  List<Map> _types = [];
  String? _project;
  String? _type;
  bool _asChild = false;
  ParentInfo? _parent;
  List<Choice> _recentPicks = [];
  List<Choice> _restPicks = [];
  String? _pendingProject;
  String? _pendingParent;
  bool _destOpen = true;

  PickedMedia? _media;
  bool _attach = false;
  bool _includeEnv = true;
  ({String appVersion, String model, String os})? _device;

  bool _busy = false;
  String _status = '';
  String _created = '';
  bool _retryAttach = false;

  String get _platform => Platform.isIOS ? 'iOS' : 'Android';

  @override
  void initState() {
    super.initState();
    _actual.addListener(() => setState(() {}));
    _init();
  }

  @override
  void dispose() {
    _shareSub?.cancel();
    _linkSub?.cancel();
    _http.close();
    super.dispose();
  }

  Future<void> _init() async {
    _device = await _readDevice();
    _saved = await Store.load();
    _site.text = _saved.site;
    _email.text = _saved.email;
    _remember = _saved.remember;
    _token.text = _saved.token;
    setState(() {});
    _shareSub = ShareChannel.stream.listen(_receivePath);
    final shared = await ShareChannel.initial();
    if (shared != null) await _receivePath(shared);
    final links = AppLinks();
    _linkSub = links.uriLinkStream.listen((u) => _receiveSetup(u.toString()));
    if (_saved.remember && _saved.token.isNotEmpty && _saved.site.isNotEmpty)
      await _connect();
  }

  /// 기기 정보는 한 번만 읽고, 화면 크기는 회전을 따라가도록 매번 읽는다.
  Future<({String appVersion, String model, String os})> _readDevice() async {
    final info = await PackageInfo.fromPlatform();
    final device = DeviceInfoPlugin();
    var model = '', os = '';
    if (Platform.isAndroid) {
      final a = await device.androidInfo;
      final maker = a.manufacturer.trim();
      model = a.model.toLowerCase().startsWith(maker.toLowerCase())
          ? a.model
          : '$maker ${a.model}';
      os = 'Android ${a.version.release}';
    } else if (Platform.isIOS) {
      final i = await device.iosInfo;
      model = i.utsname.machine;
      os = 'iOS ${i.systemVersion}';
    }
    return (appVersion: info.version, model: model, os: os);
  }

  String get _environment {
    final d = _device;
    if (d == null) return '';
    final size = ui.PlatformDispatcher.instance.views.first.physicalSize;
    return describeEnvironment(
      platform: _platform,
      appVersion: d.appVersion,
      model: d.model,
      os: d.os,
      width: size.width.round(),
      height: size.height.round(),
    );
  }

  void _say(String text) => setState(() => _status = text);

  // ---------- 미디어 ----------
  Future<void> _receivePath(String path) async {
    try {
      final media = checkMedia(await File(path).readAsBytes());
      setState(() {
        _media = media;
        _attach = true;
      });
      _say('${media.isImage ? '스크린샷' : '영상'}을 받았어요. 실제 결과를 적어 주세요.');
      _actualFocus.requestFocus();
    } on FormatException catch (e) {
      _say(e.message);
    } catch (_) {
      _say('파일을 읽지 못했어요.');
    }
  }

  Future<void> _pickMedia() async {
    final file = await ImagePicker().pickMedia();
    if (file == null) return;
    try {
      final media = checkMedia(await file.readAsBytes());
      setState(() {
        _media = media;
        _attach = true;
      });
    } on FormatException catch (e) {
      _say(e.message);
    }
  }

  // ---------- 연결 ----------
  Future<void> _connect() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _api = null;
      _projects = [];
      _types = [];
      _project = null;
      _type = null;
      _parent = null;
      _recentPicks = [];
      _restPicks = [];
    });
    _say('Jira에 연결하는 중…');
    try {
      final config = JiraConfig(
        site: site(_site.text),
        email: _email.text.trim(),
        token: _token.text.trim(),
      );
      final conn = await connect(config, _http);
      await Store.saveConnection(
        config.withBase(conn.base),
        remember: _remember,
      );
      _saved = await Store.load();
      setState(() {
        _api = conn.client;
        _connectedSite = config.site;
        _projects = conn.projects.cast<Map>();
        if (!_remember) _token.clear();
      });
      _say(_projects.isEmpty ? '접근 가능한 프로젝트가 없어요.' : '연결했어요. 보낼 곳을 확인해 주세요.');
      await _applySavedDestination();
    } on JiraException catch (e) {
      _say(e.message);
    } on TimeoutException {
      _say('Jira 응답이 없어요. 네트워크를 확인해 주세요.');
    } catch (_) {
      _say('Jira에 연결하지 못했어요. 네트워크를 확인해 주세요.');
    } finally {
      setState(() => _busy = false);
    }
  }

  Future<void> _applySavedDestination() async {
    final parentKey =
        _pendingParent ??
        (_saved.defaultParent.isNotEmpty ? _saved.defaultParent : null);
    final project =
        _pendingProject ??
        (_saved.recentProject.isNotEmpty ? _saved.recentProject : null);
    _pendingParent = null;
    _pendingProject = null;
    if (parentKey != null) {
      setState(() => _asChild = true);
      _parentKey.text = parentKey;
      if (project != null && _projects.any((p) => '${p['id']}' == project))
        await _selectProject(project);
      await _verifyParent();
    } else if (project != null &&
        _projects.any((p) => '${p['id']}' == project)) {
      await _selectProject(project);
    }
    if (_ready) setState(() => _destOpen = false);
  }

  Future<void> _disconnect() async {
    await Store.forget();
    setState(() {
      _api = null;
      _remember = false;
      _projects = [];
      _types = [];
      _project = null;
      _type = null;
      _parent = null;
      _destOpen = true;
    });
    _token.clear();
    _say('연결을 끊고 저장한 토큰을 지웠어요.');
  }

  Future<void> _receiveSetup(String link) async {
    final r = parseSetupLink(link, now: DateTime.now().millisecondsSinceEpoch);
    if (r.error != null) {
      _say(r.error!);
      return;
    }
    final v = r.value!;
    final masked = v.token.isEmpty
        ? '(토큰 없음 · 직접 입력)'
        : '••••${v.token.substring(v.token.length > 4 ? v.token.length - 4 : 0)}';
    if (!mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('이 설정으로 연결할까요?'),
        content: Text(
          [
            '사이트: ${v.site}',
            '이메일: ${v.email}',
            '토큰: $masked',
            if (v.parent.isNotEmpty) '상위 티켓: ${v.parent}',
          ].join('\n'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('취소'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('연결'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    _site.text = v.site;
    _email.text = v.email;
    if (v.token.isNotEmpty) _token.text = v.token;
    _pendingProject = v.project.isEmpty ? null : v.project;
    _pendingParent = v.parent.isEmpty ? null : v.parent;
    if (_token.text.trim().isEmpty) {
      _say('사이트와 이메일을 채웠어요. 토큰만 넣고 연결해 주세요.');
      return;
    }
    await _connect();
  }

  Future<void> _scan() async {
    final raw = await Navigator.of(context)
        .push<String>(MaterialPageRoute(builder: (_) => const ScanPage()));
    if (raw != null) await _receiveSetup(raw);
  }

  // ---------- 목적지 ----------
  Future<void> _selectProject(String id) async {
    final api = _api;
    if (api == null) return;
    setState(() {
      _project = id;
      _types = [];
      _type = null;
      _parent = null;
      _recentPicks = [];
      _restPicks = [];
    });
    try {
      final types = await api.types(id);
      if (_project != id) return;
      setState(() => _types = types.cast<Map>());
      _refreshType();
      if (_asChild) await _loadParents();
    } on JiraException catch (e) {
      _say(e.message);
    }
  }

  List<Map> get _visibleTypes =>
      _types.where((t) => (t['subtask'] == true) == _asChild).toList();

  void _refreshType() {
    final types = _visibleTypes;
    final favorite = _asChild
        ? types
              .where(
                (t) => RegExp(
                  r'^버그\s*\(하위\)$|^sub[- ]?task bug$|^bug\s*\(sub[- ]?task\)$',
                  caseSensitive: false,
                ).hasMatch('${t['name']}'),
              )
              .followedBy(types)
              .firstOrNull
        : types
              .where(
                (t) => RegExp(
                  r'^bug$|^버그$',
                  caseSensitive: false,
                ).hasMatch('${t['name']}'),
              )
              .firstOrNull;
    setState(() => _type = favorite == null ? null : '${favorite['id']}');
  }

  Future<void> _loadParents() async {
    final api = _api, project = _project;
    if (api == null || project == null) return;
    try {
      final list = await api.parents(project);
      if (_project != project) return;
      final merged = withRecent(list, _saved.recent, project);
      setState(() {
        _recentPicks = merged.recent;
        _restPicks = merged.rest;
      });
      if (list.isEmpty && merged.recent.isEmpty)
        _say('고를 수 있는 상위 티켓이 없어요. 키를 직접 입력해 주세요.');
    } on JiraException catch (e) {
      _say('상위 티켓 목록을 불러오지 못했어요. 키를 직접 입력해 주세요. ${e.message}');
    }
  }

  Future<void> _verifyParent() async {
    final api = _api;
    if (api == null) return;
    setState(() => _parent = null);
    try {
      final p = await api.parent(_parentKey.text);
      if (!_projects.any((x) => '${x['id']}' == p.project)) {
        throw JiraException('상위 티켓의 프로젝트에서 이슈를 만들 수 없어요.');
      }
      if (_project != p.project || _types.isEmpty)
        await _selectProject(p.project);
      if (_recentPicks.isEmpty && _restPicks.isEmpty) await _loadParents();
      setState(() {
        _parent = p;
        _parentKey.text = p.key;
      });
    } on JiraException catch (e) {
      _say(e.message);
    }
  }

  bool get _ready =>
      _api != null &&
      _type != null &&
      (!_asChild || (_parent != null && _parent!.project == _project));

  String get _destinationSummary {
    if (_api == null) return '연결 안 됨';
    if (!_ready) return '목적지를 골라 주세요';
    final p = _projects.firstWhere(
      (x) => '${x['id']}' == _project,
      orElse: () => {},
    );
    final t = _types.firstWhere((x) => '${x['id']}' == _type, orElse: () => {});
    return [
      '✓ ${p['key'] ?? ''}',
      '${t['name'] ?? ''}',
      if (_asChild && _parent != null) '${_parent!.key} 아래',
    ].where((x) => x.trim().isNotEmpty).join(' · ');
  }

  // ---------- 보내기 ----------
  Map<String, String?> get _input => {
    'title': _title.text,
    'steps': _steps.text,
    'actual': _actual.text,
    'expected': _expected.text,
    'error': _error.text,
    'environment': _includeEnv ? _environment : '',
  };

  Future<void> _send() async {
    final api = _api;
    if (api == null || !_ready || _busy || _created.isNotEmpty) return;
    final problem = validate(_input);
    if (problem != null) {
      _say(problem);
      _actualFocus.requestFocus();
      return;
    }
    final report = buildReport(_input, platform: _platform);
    final media = _attach ? _media : null;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Jira로 보낼까요?'),
        content: Text(
          '$_destinationSummary\n\n제목: ${report.title}\n이슈 1건${media != null ? '과 첨부 파일 1개' : ''}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('취소'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('보내기'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    _say('Jira 이슈를 만드는 중…');
    try {
      final key = await api.create(
        project: _project!,
        type: _type!,
        title: report.title,
        description: toAdf(report),
        parent: _asChild ? _parent!.key : null,
      );
      setState(() => _created = key);
      await _rememberDestination();
      if (media != null) {
        await _upload(media);
      } else {
        _say('$key 등록 완료.');
      }
    } on JiraException catch (e) {
      _say('${e.message} 이미 생성됐는지 Jira에서 확인한 다음 다시 시도해 주세요.');
    } on TimeoutException {
      _say('등록을 확인하지 못했어요. 중복을 막으려면 Jira에서 먼저 확인하세요.');
    } catch (_) {
      _say('등록을 확인하지 못했어요. 중복을 막으려면 Jira에서 먼저 확인하세요.');
    } finally {
      setState(() => _busy = false);
    }
  }

  Future<void> _upload(PickedMedia media) async {
    setState(() => _retryAttach = false);
    try {
      await _api!.attach(
        _created,
        media.bytes,
        media.mime,
        name: attachmentName(1, media.mime),
      );
      _say('$_created 등록과 파일 첨부 완료.');
    } catch (e) {
      setState(() => _retryAttach = true);
      _say(
        '이슈는 만들어졌지만 파일 첨부가 실패했어요. ${e is JiraException ? e.message : ''} 다시 첨부하기 전에 Jira에서 확인해 주세요.',
      );
    }
  }

  Future<void> _rememberDestination() async {
    if (_asChild && _parent != null) {
      final picked = [
        ..._recentPicks,
        ..._restPicks,
      ].where((c) => c.key == _parent!.key).firstOrNull;
      _saved.recent = rememberRecent(
        _saved.recent,
        Choice(
          _parent!.key,
          picked?.label ?? '${_parent!.key} · ${_parent!.summary}',
          _project!,
        ),
      );
    }
    _saved.recentProject = _project!;
    await Store.saveRecent(_connectedSite, _project!, _saved.recent);
  }

  void _newReport() {
    for (final c in [_title, _steps, _actual, _expected, _error]) {
      c.clear();
    }
    setState(() {
      _media = null;
      _attach = false;
      _created = '';
      _retryAttach = false;
      _status = '';
    });
  }

  // ---------- 화면 ----------
  Widget _card({
    required String step,
    required String title,
    required List<Widget> children,
  }) => Card(
    elevation: 0,
    margin: const EdgeInsets.fromLTRB(14, 10, 14, 0),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: const BorderSide(color: Color(0xFFDBE3EF)),
    ),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _stepChip(step),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ...children,
        ],
      ),
    ),
  );

  Widget _stepChip(String step) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    decoration: BoxDecoration(
      color: const Color(0xFFEDF2FF),
      borderRadius: BorderRadius.circular(6),
    ),
    child: Text(
      step,
      style: const TextStyle(
        color: Color(0xFF2654CA),
        fontWeight: FontWeight.w700,
        fontFamily: 'monospace',
      ),
    ),
  );

  Widget _field(
    TextEditingController c,
    String label, {
    int lines = 1,
    bool obscure = false,
    String? hint,
    FocusNode? focus,
    TextInputType? type,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: TextField(
      controller: c,
      focusNode: focus,
      obscureText: obscure,
      minLines: lines,
      maxLines: obscure ? 1 : (lines == 1 ? 1 : 6),
      keyboardType: type,
      enabled: !_busy && _created.isEmpty,
      decoration: InputDecoration(labelText: label, hintText: hint),
    ),
  );

  Widget _destination() {
    final connected = _api != null;
    return Card(
      elevation: 0,
      margin: const EdgeInsets.fromLTRB(14, 12, 14, 0),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: Color(0xFFDBE3EF)),
      ),
      child: ExpansionTile(
        key: ValueKey('dest-$_destOpen'),
        initiallyExpanded: _destOpen,
        onExpansionChanged: (v) => _destOpen = v,
        shape: const Border(),
        title: Row(
          children: [
            _stepChip('01'),
            const SizedBox(width: 8),
            const Text(
              '어디로 보낼까요?',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
            ),
          ],
        ),
        subtitle: Text(
          _destinationSummary,
          style: TextStyle(
            color: _ready ? const Color(0xFF1D7A46) : const Color(0xFF54647E),
            fontWeight: FontWeight.w600,
          ),
        ),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        children: [
          if (!connected) ...[
            OutlinedButton.icon(
              onPressed: _busy ? null : _scan,
              icon: const Icon(Icons.qr_code_scanner),
              label: const Text('QR로 설정 받기 (PC Chrome에서)'),
            ),
            const SizedBox(height: 12),
            _field(
              _site,
              'Jira 사이트',
              hint: 'https://팀이름.atlassian.net',
              type: TextInputType.url,
            ),
            _field(_email, 'Atlassian 이메일', type: TextInputType.emailAddress),
            _field(_token, 'API 토큰', obscure: true),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _remember,
              onChanged: _busy
                  ? null
                  : (v) => setState(() => _remember = v ?? false),
              title: const Text('이 기기에서 연결 기억'),
              subtitle: const Text('토큰은 기기 보안 저장소에만 둬요. 연결 끊기로 지울 수 있어요.'),
            ),
            FilledButton(
              onPressed: _busy ? null : _connect,
              child: const Text('연결하고 프로젝트 불러오기'),
            ),
          ] else ...[
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: _project,
              decoration: const InputDecoration(labelText: '프로젝트'),
              items: [
                for (final p in _projects)
                  DropdownMenuItem(
                    value: '${p['id']}',
                    child: Text(
                      '${p['key']} · ${p['name']}',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: _busy || _created.isNotEmpty
                  ? null
                  : (v) => v == null ? null : _selectProject(v),
            ),
            const SizedBox(height: 10),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _asChild,
              title: const Text('기존 티켓(에픽)의 하위로 만들기'),
              onChanged: _project == null || _busy
                  ? null
                  : (v) {
                      setState(() {
                        _asChild = v;
                        _parent = null;
                      });
                      _refreshType();
                      if (v) _loadParents();
                    },
            ),
            if (_asChild) ...[
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue:
                    [
                      ..._recentPicks,
                      ..._restPicks,
                    ].any((c) => c.key == _parent?.key)
                    ? _parent?.key
                    : null,
                decoration: const InputDecoration(labelText: '상위 티켓 고르기'),
                items: [
                  if (_recentPicks.isNotEmpty)
                    const DropdownMenuItem(
                      enabled: false,
                      value: '__recent',
                      child: Text(
                        '최근 보낸 곳',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  for (final c in _recentPicks)
                    DropdownMenuItem(
                      value: c.key,
                      child: Text(c.label, overflow: TextOverflow.ellipsis),
                    ),
                  if (_restPicks.isNotEmpty)
                    const DropdownMenuItem(
                      enabled: false,
                      value: '__rest',
                      child: Text(
                        '진행 중인 티켓',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  for (final c in _restPicks)
                    if (!_recentPicks.any((r) => r.key == c.key))
                      DropdownMenuItem(
                        value: c.key,
                        child: Text(c.label, overflow: TextOverflow.ellipsis),
                      ),
                ],
                onChanged: _busy
                    ? null
                    : (v) {
                        if (v == null || v.startsWith('__')) return;
                        _parentKey.text = v;
                        _verifyParent();
                      },
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: _field(_parentKey, '또는 상위 티켓 키', hint: 'PROJ-123'),
                  ),
                  const SizedBox(width: 8),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: OutlinedButton(
                      onPressed: _busy ? null : _verifyParent,
                      child: const Text('확인'),
                    ),
                  ),
                ],
              ),
              if (_parent != null)
                Text(
                  '${_parent!.key} · ${_parent!.summary}',
                  style: const TextStyle(color: Color(0xFF1D7A46)),
                ),
            ],
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: _type,
              key: ValueKey('type-$_project-$_asChild-${_types.length}'),
              decoration: const InputDecoration(labelText: '이슈 유형'),
              items: [
                for (final t in _visibleTypes)
                  DropdownMenuItem(
                    value: '${t['id']}',
                    child: Text('${t['name']}'),
                  ),
              ],
              onChanged: _busy ? null : (v) => setState(() => _type = v),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                if (_asChild && _parent != null)
                  TextButton(
                    onPressed: () async {
                      await Store.saveDefaultParent(
                        _connectedSite,
                        _parent!.key,
                      );
                      _saved = await Store.load();
                      _say('${_parent!.key}을 기본 상위 티켓으로 저장했어요.');
                    },
                    child: const Text('기본 상위 티켓으로 저장'),
                  ),
                const Spacer(),
                TextButton(
                  onPressed: _busy ? null : _disconnect,
                  child: const Text('연결 끊기'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _attachment() => _card(
    step: '02',
    title: '첨부',
    children: [
      if (_media == null)
        Text(
          Platform.isAndroid
              ? '다른 앱에서 스크린샷이나 화면 녹화를 "공유 → BugClip"으로 보내거나, 아래에서 고르세요.'
              : '아래에서 스크린샷이나 영상을 고르세요.',
          style: const TextStyle(color: Color(0xFF54647E)),
        )
      else if (_media!.isImage)
        ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.memory(_media!.bytes, height: 260, fit: BoxFit.contain),
        )
      else
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: const Icon(Icons.movie_outlined),
          title: Text(attachmentName(1, _media!.mime)),
          subtitle: Text(
            '${(_media!.bytes.length / 1048576).toStringAsFixed(1)} MB',
          ),
        ),
      const SizedBox(height: 8),
      Row(
        children: [
          OutlinedButton.icon(
            onPressed: _busy || _created.isNotEmpty ? null : _pickMedia,
            icon: const Icon(Icons.photo_library_outlined),
            label: Text(_media == null ? '갤러리에서 고르기' : '다른 파일 고르기'),
          ),
          const SizedBox(width: 8),
          if (_media != null)
            TextButton(
              onPressed: _busy || _created.isNotEmpty
                  ? null
                  : () => setState(() {
                      _media = null;
                      _attach = false;
                    }),
              child: const Text('빼기'),
            ),
        ],
      ),
      if (_media != null)
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _attach,
          onChanged: _created.isNotEmpty
              ? null
              : (v) => setState(() => _attach = v ?? false),
          title: const Text('Jira에 파일 첨부'),
          subtitle: const Text('민감한 정보가 보이면 체크를 끄세요.'),
        ),
    ],
  );

  Widget _content() => _card(
    step: '03',
    title: '무슨 문제가 있었나요?',
    children: [
      _field(_actual, '실제 결과 (필수)', lines: 3, focus: _actualFocus),
      _field(_title, '제목', hint: '비우면 실제 결과의 첫 줄을 제목으로 써요'),
      _field(_steps, '재현 단계', lines: 3, hint: '1. 주문 목록 열기\n2. 결제 확인 선택'),
      _field(_expected, '기대 결과', lines: 2),
      _field(_error, '오류 메시지·추가 메모', lines: 2),
      CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        value: _includeEnv,
        onChanged: _created.isNotEmpty
            ? null
            : (v) => setState(() => _includeEnv = v ?? true),
        title: const Text('테스트 환경 포함'),
        subtitle: Text(_environment),
      ),
    ],
  );

  Widget _sendBar() => Material(
    elevation: 8,
    color: Colors.white,
    child: SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_status.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(
                  _status,
                  style: const TextStyle(color: Color(0xFF243E82)),
                ),
              ),
            if (_created.isEmpty)
              FilledButton(
                style: FilledButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                onPressed: _ready && !_busy && _actual.text.trim().isNotEmpty
                    ? _send
                    : null,
                child: Text(_busy ? '처리 중…' : 'Jira 이슈 만들기'),
              )
            else
              Row(
                children: [
                  Expanded(
                    child: FilledButton.tonal(
                      onPressed: () => launchUrl(
                        Uri.parse(
                          '$_connectedSite/browse/${Uri.encodeComponent(_created)}',
                        ),
                        mode: LaunchMode.externalApplication,
                      ),
                      child: Text('$_created 열기'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (_retryAttach && _media != null)
                    OutlinedButton(
                      onPressed: _busy ? null : () => _upload(_media!),
                      child: const Text('파일만 다시 첨부'),
                    ),
                  if (!_retryAttach)
                    FilledButton(
                      onPressed: _newReport,
                      child: const Text('새 제보'),
                    ),
                ],
              ),
          ],
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('BugClip · 버그 리포트')),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 16),
        children: [_destination(), _attachment(), _content()],
      ),
      bottomNavigationBar: _sendBar(),
    );
  }
}
