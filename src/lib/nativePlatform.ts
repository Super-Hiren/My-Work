import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { Note, RecurringBill, Task } from '../types/workspace';
import { clampDueDayForMonth, formatCurrency, getMonthKey } from './finance';
import { formatTime12h, getNoteReminderDate, getTaskReminderDate } from './reminders';

export const NATIVE_FILES_SUBDIR = 'MySpaceOS';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Deterministic positive 32-bit integer notification ID from a string key
 * so rescheduling/cancelling updates the exact same alarm.
 */
function hashNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash);
  return positive === 0 ? 1 : positive % 2_000_000_000;
}

export async function configureNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#0f172a' : '#f8fafc' });
  } catch {
    // Ignore on platforms that don't support status bar styling
  }
}

export async function getNativeNotificationStatus(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNativePlatform()) return 'unsupported';
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNativePlatform()) return 'unsupported';
  try {
    const status = await LocalNotifications.requestPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'denied';
  }
}

/**
 * Schedules true OS-level Android Local Notifications for Tasks, Notes, and Recurring Bills
 * so alerts fire even when the app is completely CLOSED or the phone screen is locked!
 */
export async function syncNativeScheduledReminders(params: {
  tasks: Task[];
  notes: Note[];
  recurringBills: RecurringBill[];
  currency: string;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    // Clear previously scheduled alarms and re-sync cleanly
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const nowMs = Date.now();
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle: boolean };
    }> = [];

    // 1. Tasks
    for (const task of params.tasks) {
      if (task.done || !task.reminderEnabled || task.reminderNotifiedAt) continue;
      const at = getTaskReminderDate(task);
      if (!at || at.getTime() <= nowMs + 5_000) continue;
      const timeLabel = formatTime12h(task.dueTime) || '9:00 AM';
      notifications.push({
        id: hashNotificationId(`task:${task.id}`),
        title: 'Task Reminder',
        body: `${task.title} (${task.priority} priority • ${timeLabel})`,
        schedule: { at, allowWhileIdle: true },
      });
    }

    // 2. Notes
    for (const note of params.notes) {
      if (!note.reminderEnabled || note.reminderNotifiedAt) continue;
      const at = getNoteReminderDate(note);
      if (!at || at.getTime() <= nowMs + 5_000) continue;
      const timeLabel = formatTime12h(note.dueTime) || '9:00 AM';
      notifications.push({
        id: hashNotificationId(`note:${note.id}`),
        title: 'Memory Reminder',
        body: `${note.title} (${timeLabel})`,
        schedule: { at, allowWhileIdle: true },
      });
    }

    // 3. Recurring Bills / EMIs (schedule next upcoming occurrence)
    const now = new Date();
    const currentMonthKey = getMonthKey(now);
    for (const bill of params.recurringBills) {
      if (!bill.reminderEnabled) continue;
      let year = now.getFullYear();
      let monthIndex = now.getMonth();
      let hours = 9;
      let minutes = 0;
      if (bill.reminderTime && /^\d{2}:\d{2}$/.test(bill.reminderTime)) {
        const [hh, mm] = bill.reminderTime.split(':').map(Number);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          hours = hh;
          minutes = mm;
        }
      }

      let day = clampDueDayForMonth(bill.dueDay, year, monthIndex);
      let at = new Date(year, monthIndex, day, hours, minutes, 0, 0);

      // If already paid or already passed this month, schedule for next month
      if (bill.lastPaidMonth === currentMonthKey || at.getTime() <= nowMs + 5_000) {
        monthIndex += 1;
        if (monthIndex > 11) {
          monthIndex = 0;
          year += 1;
        }
        day = clampDueDayForMonth(bill.dueDay, year, monthIndex);
        at = new Date(year, monthIndex, day, hours, minutes, 0, 0);
      }

      notifications.push({
        id: hashNotificationId(`bill:${bill.id}`),
        title: 'Bill / EMI Reminder',
        body: `${bill.title} — ${formatCurrency(bill.amount, params.currency)} due`,
        schedule: { at, allowWhileIdle: true },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications: notifications.slice(0, 60) });
    }
  } catch {
    // Ignore scheduling errors gracefully
  }
}

export async function fireNativeTestNotification(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashNotificationId('myspace-test-notification'),
          title: 'MySpace OS — Reminder Test',
          body: 'Background notifications work on this phone even when the app is closed!',
          schedule: { at: new Date(Date.now() + 2000), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return cleaned || `file_${Date.now()}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode file.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

/**
 * Saves an uploaded file into the phone's dedicated Documents/MySpaceOS folder
 * (device-only, NEVER synced to Supabase cloud).
 */
export async function writeBlobToNativeFolder(
  fileName: string,
  blob: Blob
): Promise<string> {
  const safeName = `${Date.now()}_${sanitizeFileName(fileName)}`;
  const path = `${NATIVE_FILES_SUBDIR}/${safeName}`;
  const data = await blobToBase64(blob);
  await Filesystem.writeFile({
    path,
    data,
    directory: Directory.Documents,
    recursive: true,
  });
  return safeName;
}

export async function readBlobFromNativeFolder(
  localFileName: string,
  mimeType: string
): Promise<Blob | null> {
  try {
    const res = await Filesystem.readFile({
      path: `${NATIVE_FILES_SUBDIR}/${localFileName}`,
      directory: Directory.Documents,
    });
    if (typeof res.data === 'string') {
      return base64ToBlob(res.data, mimeType);
    }
    return res.data;
  } catch {
    return null;
  }
}

export async function deleteBlobFromNativeFolder(localFileName: string): Promise<boolean> {
  try {
    await Filesystem.deleteFile({
      path: `${NATIVE_FILES_SUBDIR}/${localFileName}`,
      directory: Directory.Documents,
    });
    return true;
  } catch {
    return false;
  }
}
