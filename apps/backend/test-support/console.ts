/** Mutes `console.error` for the current test and returns the spy to assert on. */
export function silenceConsoleError() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}
