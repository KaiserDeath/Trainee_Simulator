// Hub addresses for the trainer's simulator tools:
//   #hub-simulator                 session directory
//   #hub-simulator/session/:id     one session's review
//   #hub-simulator-statistics      operation statistics
//   #hub-simulator-settings        workload and session limits
const SESSION = /^simulator\/session\/([^/?]+)$/;

export function simulatorRoute(section) {
  if (section === 'simulator') return {section: 'trainees', sessionId: null};
  if (section === 'simulator-statistics') return {section: 'statistics', sessionId: null};
  if (section === 'simulator-settings') return {section: 'settings', sessionId: null};
  const match = SESSION.exec(section);
  if (!match) return null;
  try { return {section: 'trainees', sessionId: decodeURIComponent(match[1])}; }
  catch { return {section: 'trainees', sessionId: null}; }
}

export function simulatorHref(section, sessionId) {
  if (sessionId) return `#hub-simulator/session/${encodeURIComponent(sessionId)}`;
  return section === 'trainees' ? '#hub-simulator' : `#hub-simulator-${section}`;
}

export const learnerHref = (id, tab) => `#hub-detail/${encodeURIComponent(id)}/${tab}`;
