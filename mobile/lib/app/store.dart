// 기억해 두는 값들. 토큰은 보안 저장소에만, 나머지는 일반 설정에 둔다.
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/jira.dart';

class Saved {
  Saved({
    this.site = '',
    this.email = '',
    this.base = '',
    this.remember = false,
    this.token = '',
    this.recentProject = '',
    this.recent = const [],
    this.defaultParent = '',
  });
  String site, email, base, token, recentProject, defaultParent;
  bool remember;
  List<Choice> recent;
}

class Store {
  static const _secure = FlutterSecureStorage();
  static const _tokenKey = 'jira_token';

  static Future<Saved> load() async {
    final p = await SharedPreferences.getInstance();
    final remember = p.getBool('remember') ?? false;
    final site = p.getString('site') ?? '';
    List<Choice> recent = const [];
    try {
      final raw = jsonDecode(p.getString('recent:$site') ?? '[]') as List;
      recent = raw.map((j) => Choice.fromJson(Map<String, dynamic>.from(j as Map))).toList();
    } catch (_) {}
    return Saved(
      site: site,
      email: p.getString('email') ?? '',
      base: p.getString('base') ?? '',
      remember: remember,
      token: remember ? (await _secure.read(key: _tokenKey) ?? '') : '',
      recentProject: p.getString('recentProject:$site') ?? '',
      recent: recent,
      defaultParent: p.getString('defaultParent:$site') ?? '',
    );
  }

  static Future<void> saveConnection(JiraConfig config, {required bool remember}) async {
    final p = await SharedPreferences.getInstance();
    await p.setString('site', config.site);
    await p.setString('email', config.email);
    await p.setString('base', config.base);
    await p.setBool('remember', remember);
    if (remember) {
      await _secure.write(key: _tokenKey, value: config.token);
    } else {
      await _secure.delete(key: _tokenKey);
    }
  }

  static Future<void> forget() async {
    final p = await SharedPreferences.getInstance();
    await p.setBool('remember', false);
    await p.remove('base');
    await _secure.delete(key: _tokenKey);
  }

  static Future<void> saveRecent(String site, String project, List<Choice> recent) async {
    final p = await SharedPreferences.getInstance();
    await p.setString('recentProject:$site', project);
    await p.setString('recent:$site', jsonEncode(recent.map((c) => c.toJson()).toList()));
  }

  static Future<void> saveDefaultParent(String site, String key) async {
    final p = await SharedPreferences.getInstance();
    if (key.isEmpty) {
      await p.remove('defaultParent:$site');
    } else {
      await p.setString('defaultParent:$site', key);
    }
  }
}
