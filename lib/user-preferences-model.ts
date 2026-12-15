// Implements: REQ-PERF-LOAD-01 REQ-CFG-04
export const NOTIFICATION_CHANNELS = [
  "sectionPublications",
  "teacherAnnouncements",
  "gradeChanges",
  "assessmentReminders",
] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];
export type ChannelPreference = { web: boolean; push: boolean };
export type UserPreferences = {
  channels: Record<NotificationChannel, ChannelPreference>;
  reducedMotion: boolean;
};

// Implements: REQ-CFG-04
export function defaultPreferences(): UserPreferences {
  const channels = {} as Record<NotificationChannel, ChannelPreference>;

  for (const channel of NOTIFICATION_CHANNELS) {
    channels[channel] = { web: true, push: true };
  }

  return { channels, reducedMotion: false };
}

export function parseUserPreferences(input: unknown): UserPreferences | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;

  const record = input as Record<string, unknown>;
  const keys = Object.keys(record);

  if (keys.length !== 2 || typeof record.reducedMotion !== "boolean") return null;

  const rawChannels = record.channels;

  if (typeof rawChannels !== "object" || rawChannels === null || Array.isArray(rawChannels)) {
    return null;
  }

  const channelRecord = rawChannels as Record<string, unknown>;
  const channelKeys = Object.keys(channelRecord);

  if (channelKeys.length !== NOTIFICATION_CHANNELS.length) return null;

  const channels = {} as Record<NotificationChannel, ChannelPreference>;

  for (const channel of NOTIFICATION_CHANNELS) {
    const entry = channelRecord[channel];

    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return null;

    const pref = entry as Record<string, unknown>;

    if (
      Object.keys(pref).length !== 2 ||
      typeof pref.web !== "boolean" ||
      typeof pref.push !== "boolean"
    ) {
      return null;
    }

    channels[channel] = { web: pref.web, push: pref.push };
  }

  return { channels, reducedMotion: record.reducedMotion };
}
