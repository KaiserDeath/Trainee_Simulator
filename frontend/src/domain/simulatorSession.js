export const SESSION_KEY = 'casino_trainer_session';

export function savedSimulatorSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY));
    return session?.id ? session : null;
  } catch { return null; }
}
