import 'package:flutter/foundation.dart' show kDebugMode;

/// Fitur khusus tim pengembang (dasbor administrator, tombol simulasi pembayaran sandbox) hanya muncul saat
/// debug, atau pada build yang sengaja dibuat dengan `--dart-define=MODE_PENGEMBANG=true` (mis. untuk APK
/// demo ke lead). Build rilis untuk pelanggan tidak memuat satu pun informasi pengembangan di layar.
const bool kModePengembang = kDebugMode || bool.fromEnvironment('MODE_PENGEMBANG');
