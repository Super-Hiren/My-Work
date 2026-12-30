import type { Note, Task } from '../types/workspace';
import { formatDueBadge, getTodayKey } from './storage';

export type NotificationStatus = NotificationPermission | 'unsupported';

export function getNotificationStatus(): NotificationStatus {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function getTaskReminderDate(task: Task): Date | null {
  if (!task.dueDate) return null;
  const dateParts = task.dueDate.split('-').map(Number);
  if (dateParts.length !== 3 || !dateParts[0] || !dateParts[1] || !dateParts[2]) {
    return null;
  }
  const [y, m, d] = dateParts;

  let hours = 9;
  let minutes = 0;
  if (task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime)) {
    const [hh, mm] = task.dueTime.split(':').map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      hours = hh;
      minutes = mm;
    }
  }

  return new Date(y, m - 1, d, hours, minutes, 0, 0);
}

export function isTaskReminderDue(task: Task, now: Date = new Date()): boolean {
  if (task.done) return false;
  if (!task.reminderEnabled) return false;
  if (task.reminderNotifiedAt) return false;

  const reminderAt = getTaskReminderDate(task);
  if (!reminderAt) return false;
  return reminderAt.getTime() <= now.getTime();
}

export function getDueTaskReminders(tasks: Task[], now: Date = new Date()): Task[] {
  return tasks.filter((task) => isTaskReminderDue(task, now));
}

export function getNoteReminderDate(note: Note): Date | null {
  if (!note.dueDate) return null;
  const dateParts = note.dueDate.split('-').map(Number);
  if (dateParts.length !== 3 || !dateParts[0] || !dateParts[1] || !dateParts[2]) {
    return null;
  }
  const [y, m, d] = dateParts;

  let hours = 9;
  let minutes = 0;
  if (note.dueTime && /^\d{2}:\d{2}$/.test(note.dueTime)) {
    const [hh, mm] = note.dueTime.split(':').map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      hours = hh;
      minutes = mm;
    }
  }

  return new Date(y, m - 1, d, hours, minutes, 0, 0);
}

export function isNoteReminderDue(note: Note, now: Date = new Date()): boolean {
  if (!note.reminderEnabled) return false;
  if (note.reminderNotifiedAt) return false;
  const reminderAt = getNoteReminderDate(note);
  if (!reminderAt) return false;
  return reminderAt.getTime() <= now.getTime();
}

export function getDueNoteReminders(notes: Note[], now: Date = new Date()): Note[] {
  return notes.filter((note) => isNoteReminderDue(note, now));
}

export function formatTime12h(dueTime?: string | null): string {
  if (!dueTime || !/^\d{2}:\d{2}$/.test(dueTime)) return '';
  const [hh, mm] = dueTime.split(':').map(Number);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function formatTaskDueWithTime(
  dueDate: string,
  dueTime?: string | null
): { text: string; isUrgent: boolean } {
  const badge = formatDueBadge(dueDate);
  const timeText = formatTime12h(dueTime);
  if (!timeText) return badge;
  return {
    text: `${badge.text} • ${timeText}`,
    isUrgent: badge.isUrgent,
  };
}

export function showBrowserNotification(title: string, body: string, tag?: string): boolean {
  if (getNotificationStatus() !== 'granted') return false;
  try {
    const notification = new window.Notification(title, {
      body,
      tag,
      icon: './myspace-logo.png',
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function getDefaultReminderDateTime(now: Date = new Date()): {
  date: string;
  time: string;
} {
  const next = new Date(now.getTime() + 60 * 60 * 1000);
  const hh = String(next.getHours()).padStart(2, '0');
  const mm = String(Math.floor(next.getMinutes() / 5) * 5).padStart(2, '0');
  return {
    date: getTodayKey(next),
    time: `${hh}:${mm}`,
  };
}
