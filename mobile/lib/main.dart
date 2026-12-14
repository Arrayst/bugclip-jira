import 'package:flutter/material.dart';

import 'app/home_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const BugClipApp());
}

class BugClipApp extends StatelessWidget {
  const BugClipApp({super.key});

  @override
  Widget build(BuildContext context) {
    const navy = Color(0xFF142746);
    return MaterialApp(
      title: 'BugClip',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2858DD)),
        scaffoldBackgroundColor: const Color(0xFFF2F4F8),
        appBarTheme: const AppBarTheme(backgroundColor: navy, foregroundColor: Colors.white),
        inputDecorationTheme: const InputDecorationTheme(
          border: OutlineInputBorder(),
          isDense: true,
        ),
        useMaterial3: true,
      ),
      home: const HomePage(),
    );
  }
}
