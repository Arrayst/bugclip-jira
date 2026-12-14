// Android 공유 받기 채널. MainActivity.kt 가 공유받은 파일을 캐시에 복사해 경로를 넘긴다.
import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';

class ShareChannel {
  static const _channel = MethodChannel('bugclip/share');
  static final _controller = StreamController<String>.broadcast();
  static bool _ready = false;

  /// 앱이 실행 중일 때 새로 공유받은 파일 경로.
  static Stream<String> get stream {
    if (!_ready) {
      _ready = true;
      _channel.setMethodCallHandler((call) async {
        if (call.method == 'shared' && call.arguments is String)
          _controller.add(call.arguments as String);
      });
    }
    return _controller.stream;
  }

  /// 앱을 공유로 처음 열었을 때의 파일 경로.
  static Future<String?> initial() async {
    if (!Platform.isAndroid) return null;
    try {
      return await _channel.invokeMethod<String>('initial');
    } on PlatformException {
      return null;
    }
  }
}
