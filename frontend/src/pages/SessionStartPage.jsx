import { useHubLocale } from "../i18n/HubLocaleContext";
import { useState, useEffect } from "react";
import client, { getSimulatorSettings } from "../api/client";
import '../styles/workspace.css';
import '../styles/simulator-shell.css';

// `identity` is the signed-in Hub account. The server records that account's name
// on the session, so only the identity-free prototype asks for one.
export default function SessionStartPage({ identity, submitted = false, onSessionCreated }) {
  const { t } = useHubLocale();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const accountName = identity ? identity.displayName || identity.username : null;
  const [confirmed, setConfirmed] = useState(Boolean(accountName));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(30);

  useEffect(() => {
    const fetchDuration = async () => {
      try {
        const response = await getSimulatorSettings();
        if (response.data && response.data.sessionTimeoutMinutes !== undefined) {
          setSessionDurationMinutes(response.data.sessionTimeoutMinutes);
        }
      } catch (err) {
        console.error("Failed to load global session duration from backend", err);
      }
    };
    fetchDuration();
  }, []);

  // Step 1 — fill name
  const handleConfirmName = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setError("Please enter your first and last name.");
      return;
    }
    setError("");
    setConfirmed(true);
  };

  // Step 2 — start simulation
  const handleStartSimulation = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await client.post("/sessions/start", {
        traineeName: accountName || `${firstName.trim()} ${lastName.trim()}`,
        durationMinutes: sessionDurationMinutes,
      });
      onSessionCreated(response.data.session);
    } catch (err) {
      console.error(err);
      setError("Failed to start session. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = (id, label, placeholder, value, setValue) => (
    <label className="simulator-start-field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && handleConfirmName()}
      />
    </label>
  );

  return (
    <main className="simulator-start">
      <div className="simulator-start-card">
        <header>
          <h1>{t("Simulador DOS")}</h1>
          <p>{t("Backoffice Operator Training")}</p>
        </header>

        {submitted && <p className="simulator-start-notice" role="status">{t("Session submitted. Your trainer can now review it.")}</p>}

        {!confirmed ? (
          <>
            <p>{t("Enter your name to continue:")}</p>
            {field('trainee-first-name', t("First Name"), t("First name"), firstName, setFirstName)}
            {field('trainee-last-name', t("Last Name"), t("Last name"), lastName, setLastName)}
            {error && <p className="simulator-start-error" role="alert">{t(error)}</p>}
            <button type="button" className="simulator-start-primary" onClick={handleConfirmName}>
              {t("Continue →")}
            </button>
          </>
        ) : (
          <>
            <div className="simulator-start-operator">
              <span>{t("Operator")}</span>
              <strong>{accountName || `${firstName} ${lastName}`}</strong>
              {accountName && <small>{t("From your Training Hub account")}</small>}
            </div>

            <ul>
              <li>{t("Session duration:")} <strong>{sessionDurationMinutes} {t("minutes")}</strong></li>
              <li>{t("Operations will be generated automatically")}</li>
              <li>{t("Performance is reviewed using approved evaluation criteria")}</li>
            </ul>

            {error && <p className="simulator-start-error" role="alert">{t(error)}</p>}

            <div className="simulator-start-actions">
              {!accountName && (
                <button type="button" className="simulator-start-secondary" onClick={() => { setConfirmed(false); setError(""); }}>
                  {t("← Back")}
                </button>
              )}
              <button type="button" className="simulator-start-primary" onClick={handleStartSimulation} disabled={loading}>
                {loading ? t("Starting...") : t("▶ Start Simulation")}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
