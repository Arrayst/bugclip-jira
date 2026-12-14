import 'dart:convert';

import 'package:bugclip/core/jira.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'fixtures.dart';

http.Response _json(Object? body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

void main() {
  for (final file in fixtureFiles('jira-connection', (f) => f.startsWith('base-'))) {
    final fx = readFixture('jira-connection', file) as Map;
    test('fixture: ${fx['name']}', () async {
      final calls = <String>[];
      final s = fx['site'] as String;
      final r = fx['responses'] as Map;
      final client = MockClient((req) async {
        final url = req.url.toString();
        if (url.startsWith('$s/_edge/tenant_info')) {
          calls.add('tenantInfo');
          final t = r['tenantInfo'] as Map;
          return _json(t['body'], t['status'] as int);
        }
        if (url.startsWith('$s/rest/api/3/myself')) {
          calls.add('site:myself');
          return r['site'] == 200
              ? _json({'accountId': 'abc'})
              : http.Response('secret detail', r['site'] as int);
        }
        if (url.startsWith('$s/rest/')) {
          calls.add('site:projects');
          return _json({
            'values': [
              {'id': '10'},
            ],
            'isLast': true,
          });
        }
        if (url.startsWith('https://api.atlassian.com/ex/jira/')) {
          calls.add('gateway');
          return r['gateway'] == 200
              ? _json({
                  'values': [
                    {'id': '10'},
                  ],
                  'isLast': true,
                })
              : http.Response('secret detail', r['gateway'] as int);
        }
        throw StateError('unexpected $url');
      });
      final config = JiraConfig(site: s, email: 'qa@example.com', token: 'dummy');
      final expected = fx['expected'] as Map;
      if (expected['error'] != null) {
        await expectLater(
          connect(config, client),
          throwsA(isA<JiraException>().having((e) => e.message, 'message', expected['error'])),
        );
      } else {
        final c = await connect(config, client);
        expect(c.base, expected['base']);
        expect(c.projects.map((p) => (p as Map)['id']).toList(), ['10']);
      }
      expect(calls, expected['calls']);
    });
  }

  test('fixture: parents-order', () {
    final fx = readFixture('jira-connection', 'parents-order.json') as Map;
    final got = parentCandidates((fx['input'] as Map)['issues'] as List);
    expect(got.map((c) => {'key': c.key, 'label': c.label}).toList(), fx['expected']);
  });

  test('fixture: recent-first', () {
    final fx = readFixture('jira-connection', 'recent-first.json') as Map;
    final rem = fx['remember'] as Map;
    var list = (rem['start'] as List)
        .map((j) => Choice.fromJson(j as Map<String, dynamic>))
        .toList();
    for (final item in rem['add'] as List) {
      list = rememberRecent(list, Choice.fromJson(item as Map<String, dynamic>));
    }
    expect(list.map((x) => x.key).toList(), rem['expectedKeys']);
    final merge = fx['merge'] as Map;
    final r = withRecent(
      (merge['candidates'] as List).map((j) => Choice.fromJson(j as Map<String, dynamic>)).toList(),
      list,
      merge['project'] as String,
    );
    expect({
      'recent': r.recent.map((x) => x.key).toList(),
      'rest': r.rest.map((x) => x.key).toList(),
    }, merge['expected']);
  });

  test('gateway client posts create and attach to gateway paths', () async {
    const g = 'https://api.atlassian.com/ex/jira/0f9c2a6e-1b3d-4e5f-8a7b-9c0d1e2f3a4b';
    final urls = <String>[];
    final client = JiraClient(
      const JiraConfig(
        site: 'https://demo.atlassian.net',
        email: 'qa@example.com',
        token: 't',
        base: g,
      ),
      MockClient((req) async {
        urls.add(req.url.toString());
        return req.url.path.endsWith('/issue') ? _json({'key': 'QA-1'}) : http.Response('x', 401);
      }),
    );
    expect(await client.create(project: '1', type: '2', title: 't', description: {}), 'QA-1');
    await expectLater(
      client.attach('QA-1', utf8.encode('a'), 'image/png'),
      throwsA(isA<JiraException>().having((e) => e.status, 'status', 401)),
    );
    expect(urls, ['$g/rest/api/3/issue', '$g/rest/api/3/issue/QA-1/attachments']);
  });

  test('site rejects look-alike hosts', () {
    expect(site('https://demo.atlassian.net/'), 'https://demo.atlassian.net');
    for (final v in [
      'http://demo.atlassian.net',
      'https://demo.atlassian.net.fake.org',
      'https://demo.atlassian.net/path',
      'https://demo.atlassian.net:8443',
    ]) {
      expect(() => site(v), throwsA(isA<JiraException>()), reason: v);
    }
  });
}
