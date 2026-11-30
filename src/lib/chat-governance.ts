/**
 * Chat Message Governance Configuration
 * Centralized utility for time-window restrictions, message lifecycles, and edit permissions.
 */

// Configurable time window (in minutes) during which a user can edit their sent text message.
// Defaults to 15 minutes if not explicitly configured in environment variables.
export const CHAT_MESSAGE_EDIT_WINDOW_MINUTES = (() => {
  const envVal = Number(process.env.NEXT_PUBLIC_CHAT_MESSAGE_EDIT_WINDOW_MINUTES);
  return Number.isFinite(envVal) && envVal > 0 ? envVal : 15;
})();

export const CHAT_MESSAGE_EDIT_WINDOW_MS = CHAT_MESSAGE_EDIT_WINDOW_MINUTES * 60 * 1000;

/**
 * Checks whether a message was created within the permitted edit time window.
 */
export function isMessageWithinEditWindow(createdAt: Date | string | number): boolean {
  const createdTime = new Date(createdAt).getTime();
  if (Number.isNaN(createdTime)) return false;
  return Date.now() - createdTime <= CHAT_MESSAGE_EDIT_WINDOW_MS;
}

/**
 * Returns remaining milliseconds until a message can no longer be edited.
 */
export function getEditWindowRemainingMs(createdAt: Date | string | number): number {
  const createdTime = new Date(createdAt).getTime();
  if (Number.isNaN(createdTime)) return 0;
  const remaining = CHAT_MESSAGE_EDIT_WINDOW_MS - (Date.now() - createdTime);
  return Math.max(0, remaining);
}
