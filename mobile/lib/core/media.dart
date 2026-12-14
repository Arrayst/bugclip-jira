// 받은 파일의 실제 형식을 파일 시그니처로 판별한다 (spec: mobile-bug-report 미디어 받기).
import 'dart:typed_data';

const maxMediaBytes = 20 * 1024 * 1024;
const unsupportedMedia = 'JPG, PNG, WebP, MP4, MOV만 받을 수 있어요.';
const tooLargeMedia = '첨부는 20 MB까지 가능해요.';

String? sniffMime(Uint8List b) {
  bool at(int offset, List<int> sig) {
    if (b.length < offset + sig.length) return false;
    for (var i = 0; i < sig.length; i++) {
      if (b[offset + i] != sig[i]) return false;
    }
    return true;
  }

  if (at(0, [0xFF, 0xD8, 0xFF])) return 'image/jpeg';
  if (at(0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'image/png';
  if (at(0, 'RIFF'.codeUnits) && at(8, 'WEBP'.codeUnits)) return 'image/webp';
  if (at(4, 'ftyp'.codeUnits)) return at(8, 'qt  '.codeUnits) ? 'video/quicktime' : 'video/mp4';
  return null;
}

class PickedMedia {
  const PickedMedia(this.bytes, this.mime);
  final Uint8List bytes;
  final String mime;
  bool get isImage => mime.startsWith('image/');
}

/// 형식과 크기를 검사한다. 실패하면 사용자에게 보여 줄 문구를 던진다.
PickedMedia checkMedia(Uint8List bytes) {
  if (bytes.length > maxMediaBytes) throw const FormatException(tooLargeMedia);
  final mime = sniffMime(bytes);
  if (mime == null) throw const FormatException(unsupportedMedia);
  return PickedMedia(bytes, mime);
}
