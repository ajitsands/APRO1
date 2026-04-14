// services/notificationService.ts
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

class NotificationService {
  /**
   * Request permissions from the user
   */
  async requestPermissions() {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      return false;
    }
    
    // Check if we are in Expo Go (SDK 53/54+)
    const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('appointments', {
        name: 'Appointment Reminders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4a69bd',
        sound: 'default',
      });
      
      Notifications.setNotificationChannelAsync('shift_alerts', {
        name: 'Shift Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 200, 500],
        lightColor: '#ff5252',
        sound: 'default',
      });
    }

    if (isExpoGo) {
       console.log('Notifications: Using Local Mode for Expo Go compatibility.');
       return true; 
    }

    return true;
  }

  /**
   * Schedule a notification for an appointment
   * @param id Appointment ID
   * @param title Meeting Title / Client Name
   * @param date Date object of the appointment
   * @param reminderMinutes Minutes before to alert
   */
  async scheduleAppointmentReminder(id: string, title: string, appointmentDate: Date, reminderMinutes: number) {
    if (reminderMinutes <= 0) return;

    const triggerDate = new Date(appointmentDate.getTime() - reminderMinutes * 60000);
    
    // Don't schedule if the time has already passed
    if (triggerDate < new Date()) {
        console.log("Reminder time already passed, skipping schedule.");
        return;
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "📌 Appointment Reminder",
        body: `You have a meeting with "${title}" in ${reminderMinutes} minutes.`,
        data: { appointmentId: id },
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        ...(Platform.OS === 'android' ? { channelId: 'appointments' } : {}),
      },
      trigger: triggerDate,
    });

    return notificationId;
  }

  /**
   * Schedule a notification for shift end or extension
   * @param triggerDate When to show the alert
   * @param type 'eight_hour' or 'extension_end'
   */
  async scheduleShiftAlert(triggerDate: Date, type: 'eight_hour' | 'extension_end') {
    // Don't schedule if the time has already passed
    if (triggerDate < new Date()) return;

    const title = type === 'eight_hour' ? "⏰ Shift Alert" : "⏳ Extension Ending";
    const body = type === 'eight_hour' 
        ? "You have completed 8 hours of work. Please Clock Out or Extend your shift."
        : "Your shift extension is ending. Please Clock Out now.";

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type },
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        ...(Platform.OS === 'android' ? { channelId: 'shift_alerts' } : {}),
      },
      trigger: triggerDate,
    });

    return notificationId;
  }

  /**
   * Cancel all notifications (useful when rescheduling)
   */
  async cancelAllNotifications() {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }

  /**
   * Specifically cancel shift alerts if any
   */
  async cancelShiftAlerts() {
    // Note: Expo doesn't support canceling by channel easily, 
    // but we can clear all and reschedule appointments if needed.
    // For now, simpler to cancel all for shift transitions.
    await Notifications.cancelAllScheduledNotificationsAsync();
  }
}

export default new NotificationService();
