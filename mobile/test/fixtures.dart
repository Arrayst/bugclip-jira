import 'dart:convert';
import 'dart:io';

/// 저장소 루트의 공통 fixture 폴더 (flutter test는 mobile/ 에서 실행된다).
Directory fixtureDir(String name) => Directory('../fixtures/$name');

dynamic readFixture(String name, String file) =>
    jsonDecode(File('../fixtures/$name/$file').readAsStringSync());

List<String> fixtureFiles(String name, bool Function(String) keep) =>
    fixtureDir(name)
        .listSync()
        .whereType<File>()
        .map((f) => f.uri.pathSegments.last)
        .where(keep)
        .toList()
      ..sort();
