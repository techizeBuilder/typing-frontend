// Full screen for a test, like the real exam. Browsers only allow it from a click,
// so call enterExamFullscreen() directly inside the Start button's handler.
const TEST_PATHS = ['/test', '/steno-test'];
export const isTestPath = (pathname) => TEST_PATHS.includes(pathname);

let enteredForTest = false;

export function enterExamFullscreen() {
  if (document.fullscreenElement) return; // the student's own full screen: leave it alone
  enteredForTest = true;
  // Refused (or unsupported, e.g. iPhone): the test still opens normally.
  document.documentElement.requestFullscreen?.()?.catch(() => { enteredForTest = false; });
}

/** Leaves full screen only if Start turned it on. */
export function leaveExamFullscreen() {
  if (!enteredForTest) return;
  enteredForTest = false;
  if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
}
