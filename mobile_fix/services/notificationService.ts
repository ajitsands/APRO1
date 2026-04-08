// services/notificationService.ts
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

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
      console.log('Failed to get push token for push notification!');
      return false;
    }

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('appointments', {
        name: 'Appointment Reminders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4a69bd',
        sound: 'default', // Using default with high importance for professional persistence
      });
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
        sound: true, // Ensuring sound is active
        priority: 'high',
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
}

export default new NotificationService();
