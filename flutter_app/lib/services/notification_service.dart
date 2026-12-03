import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class NotificationService {
  static const String _keyReminderEnabled = 'microstash_reminder_enabled';
  static const String _keyReminderHour = 'microstash_reminder_hour';
  static const String _keyReminderMinute = 'microstash_reminder_minute';
  static const String _keyLastNotifiedDate = 'microstash_last_notified_date';
  static const String _keyLastAlertTitle = 'microstash_last_alert_title';
  static const String _keyLastAlertBody = 'microstash_last_alert_body';

  static bool _isInitialized = false;
  static Timer? _scheduleTimer;
  static Map<String, dynamic>? lastAlert;

  /// Stream controller for in-app alert subscriptions and test listeners
  static final StreamController<Map<String, dynamic>> alertStreamController =
      StreamController<Map<String, dynamic>>.broadcast();

  /// Initializes daily notification reminders for Leitner spaced repetition.
  static Future<void> initialize() async {
    if (_isInitialized) return;
    _isInitialized = true;
    _startBackgroundCheckLoop();
  }

  /// Checks if daily reminders are enabled (defaults to true)
  static Future<bool> isReminderEnabled() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getBool(_keyReminderEnabled) ?? true;
    } catch (_) {
      return true;
    }
  }

  /// Toggles daily recall reminders on or off
  static Future<void> setReminderEnabled(bool enabled) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_keyReminderEnabled, enabled);
      if (enabled) {
        await scheduleDailyWorkoutReminder();
      } else {
        await cancelAllReminders();
      }
    } catch (_) {}
  }

  /// Configures daily reminder hour and minute (default: 09:00 AM)
  static Future<void> scheduleDailyWorkoutReminder({int hour = 9, int minute = 0}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt(_keyReminderHour, hour);
      await prefs.setInt(_keyReminderMinute, minute);
      await prefs.setBool(_keyReminderEnabled, true);
    } catch (_) {}
  }

  /// Evaluates pending workout cards and triggers cognitive recall reminder
  static Future<void> checkDueCardsAndNotify(int dueCount) async {
    if (dueCount <= 0) return;
    final enabled = await isReminderEnabled();
    if (!enabled) return;

    final todayStr = DateTime.now().toIso8601String().substring(0, 10);
    try {
      final prefs = await SharedPreferences.getInstance();
      final lastNotified = prefs.getString(_keyLastNotifiedDate);

      // Prevent duplicate notifications on the same day
      if (lastNotified == todayStr) return;

      await triggerInstantRecallAlert(
        title: '🧠 Cognitive Gym: $dueCount Mental Models Due',
        body: 'Retain high-leverage frameworks with 3 minutes of active recall!',
      );

      await prefs.setString(_keyLastNotifiedDate, todayStr);
    } catch (_) {}
  }

  /// Dispatches an immediate notification alert
  static Future<void> triggerInstantRecallAlert({
    required String title,
    required String body,
  }) async {
    // Android Channel: microstash_recall_channel (Daily Mental Model Recall)
    final alertData = {
      'title': title,
      'body': body,
      'channel': 'microstash_recall_channel',
      'timestamp': DateTime.now().toIso8601String(),
    };
    lastAlert = alertData;

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_keyLastAlertTitle, title);
      await prefs.setString(_keyLastAlertBody, body);
    } catch (_) {}

    alertStreamController.add(alertData);
    debugPrint('[NotificationService] [microstash_recall_channel] $title: $body');
  }

  /// Cancels all scheduled active recall notifications
  static Future<void> cancelAllReminders() async {
    _scheduleTimer?.cancel();
    _scheduleTimer = null;
  }

  static void _startBackgroundCheckLoop() {
    _scheduleTimer?.cancel();
    _scheduleTimer = Timer.periodic(const Duration(hours: 1), (timer) async {
      await evaluateScheduledReminder();
    });
  }

  /// Evaluates whether the daily reminder window is active and dispatches if due today.
  /// An optional [testDateTime] parameter allows deterministic testing.
  static Future<bool> evaluateScheduledReminder([DateTime? testDateTime]) async {
    try {
      final now = testDateTime ?? DateTime.now();
      final prefs = await SharedPreferences.getInstance();
      final enabled = prefs.getBool(_keyReminderEnabled) ?? true;
      if (!enabled) return false;

      final targetHour = prefs.getInt(_keyReminderHour) ?? 9;
      final targetMinute = prefs.getInt(_keyReminderMinute) ?? 0;

      // Fixed hourly timer window calculation:
      // When evaluated, trigger if the target time for today has arrived or passed,
      // provided a notification has not already been sent today.
      final isTimeOrPast = (now.hour > targetHour) ||
          (now.hour == targetHour && now.minute >= targetMinute);

      if (isTimeOrPast) {
        final todayStr = now.toIso8601String().substring(0, 10);
        final lastNotified = prefs.getString(_keyLastNotifiedDate);
        if (lastNotified != todayStr) {
          await triggerInstantRecallAlert(
            title: '🧠 Daily Mental Model Workout',
            body: 'Your spaced repetition review is ready. Solidify your models in 3 mins!',
          );
          await prefs.setString(_keyLastNotifiedDate, todayStr);
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  /// Evening streak-saver nudge when daily workout hasn't been completed by 8:00 PM
  static Future<bool> evaluateEveningStreakSaver(int streakDays, bool completedToday, [DateTime? testDateTime]) async {
    if (completedToday || streakDays <= 0) return false;
    final now = testDateTime ?? DateTime.now();
    if (now.hour < 20) return false;
    await triggerInstantRecallAlert(
      title: '🔥 Keep your $streakDays-day streak alive!',
      body: 'Take 60 seconds for 1 mental model rep before midnight.',
    );
    return true;
  }

  /// Weekly 1-tap check-in closing the If-Then action loop
  static Future<void> triggerWeeklyActionCheckIn(String triggerText) async {
    await triggerInstantRecallAlert(
      title: '⚡ Weekly Check-In: Did you use this?',
      body: triggerText,
    );
  }
}
