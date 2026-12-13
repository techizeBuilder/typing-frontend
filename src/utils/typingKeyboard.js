// Phones and tablets: typing practice is done on an attached (USB / Bluetooth)
// keyboard, so tapping a typing box must not open the on-screen keypad.
// inputMode="none" keeps the box focusable and physical keys still type into it.
// Only typing boxes use this; login, search and other forms keep the keypad.
// iPadOS reports itself as a Mac, hence the touch-points check.
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;

export const isMobileDevice =
  /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

export const TYPING_INPUT_MODE = isMobileDevice ? 'none' : undefined;
