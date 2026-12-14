package dev.arrayst.bugclip.mobile

import android.content.Intent
import android.net.Uri
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File

// 다른 앱의 "공유"로 받은 파일 한 개를 앱 캐시에 복사하고, 경로를 bugclip/share 채널로 넘긴다.
// 크기와 형식 검사는 Dart(core/media.dart)가 한다. 여기서는 복사 상한(21 MB)만 둔다.
class MainActivity : FlutterActivity() {
    private var channel: MethodChannel? = null
    private var initialPath: String? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "bugclip/share").also {
            it.setMethodCallHandler { call, result ->
                if (call.method == "initial") {
                    result.success(initialPath)
                    initialPath = null
                } else result.notImplemented()
            }
        }
        initialPath = copyShared(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        copyShared(intent)?.let { channel?.invokeMethod("shared", it) }
    }

    private fun copyShared(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_SEND) return null
        val uri: Uri = (if (Build.VERSION.SDK_INT >= 33)
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)) ?: return null
        return try {
            val dir = File(cacheDir, "shared").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
            val out = File(dir, "shared-${System.currentTimeMillis()}")
            contentResolver.openInputStream(uri)?.use { input ->
                out.outputStream().use { output ->
                    val buf = ByteArray(64 * 1024)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > 21L * 1024 * 1024) break
                        output.write(buf, 0, n)
                    }
                }
            } ?: return null
            out.absolutePath
        } catch (e: Exception) {
            null
        }
    }
}
