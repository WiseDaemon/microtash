import 'package:shared_preferences/shared_preferences.dart';
import '../models/idea.dart';

/// Persists daily mental model & streak state for Android/iOS home-screen widgets.
class WidgetSyncService {
  static const String _keyStreakDays = 'widget_streak_days';
  static const String _keyDailyTitle = 'widget_daily_title';
  static const String _keyDailyOneLiner = 'widget_daily_one_liner';
  static const String _keyDailyTrigger = 'widget_daily_trigger';
  static const String _keyUpdatedAt = 'widget_updated_at';

  static Future<void> syncDailyCard({
    required Idea idea,
    int streakDays = 1,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt(_keyStreakDays, streakDays);
      await prefs.setString(_keyDailyTitle, idea.title);
      await prefs.setString(_keyDailyOneLiner, idea.oneLiner);
      await prefs.setString(_keyDailyTrigger, idea.ifThenTrigger ?? '');
      await prefs.setString(_keyUpdatedAt, DateTime.now().toIso8601String());
    } catch (_) {}
  }

  static Future<Map<String, dynamic>> getWidgetSnapshot() async {
    final prefs = await SharedPreferences.getInstance();
    return {
      'streak_days': prefs.getInt(_keyStreakDays) ?? 1,
      'daily_title': prefs.getString(_keyDailyTitle) ?? 'The Inversion Principle',
      'daily_one_liner': prefs.getString(_keyDailyOneLiner) ?? 'Avoid stupidity first—brilliance takes care of itself.',
      'daily_trigger': prefs.getString(_keyDailyTrigger) ?? '',
      'updated_at': prefs.getString(_keyUpdatedAt) ?? '',
    };
  }
}
