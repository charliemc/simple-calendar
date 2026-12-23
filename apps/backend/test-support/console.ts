/** Mutes `console.error` until the test ends and returns the spy to assert on. */
export function silenceConsoleError() {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  onTestFinished(() => {
    spy.mockRestore();
  });
  return spy;
}
