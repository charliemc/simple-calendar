/** Mutes `console.error` during an expected log and returns the spy to assert on. */
export function silenceConsoleError() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}
