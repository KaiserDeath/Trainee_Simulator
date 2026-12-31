import { hubMessage, hubServerMessage } from '../../i18n/hubLocale';
import { useHubLocale } from "../../i18n/HubLocaleContext";
import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';

import {
  createGameAccount,
  getGameAccountHistory,
  getSessionById,
  rechargeGameAccount,
  redeemGameAccount,
  resetGamePassword,
  searchGameAccounts
} from '../../api/client';
import PlayerInGameModal from './PlayerInGameModal.jsx';
import { isPlayerInGameError } from './playerInGame.js';

import '../../styles/golden-dragon.css';

const GAME = 'Golden Dragon';

const formatDateTime = (value, intlLocale) => {
  if (!value) return '-';

  return new Intl.DateTimeFormat(
    intlLocale === 'en-US' ? 'en-CA' : intlLocale,
    {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }
  )
    .format(new Date(value))
    .replace(',', '');
};

const createMobileId = () => {
  const part = () =>
    Math.floor(
      100 + Math.random() * 900
    );

  return `M-${part()}-${part()}-${part()}`;
};

const createMobilePassword = () =>
  String(
    Math.floor(
      1000000 + Math.random() * 9000000
    )
  );

const toDragonCredits = amount =>
  Number(amount || 0) * 100;

const toCurrency = value =>
  Number(value || 0).toFixed(2);

const getEntriesDollars = history =>
  history
    .filter(item =>
      item.type === 'GAME ADD CREDITS'
    )
    .reduce(
      (total, item) =>
        total + Number(item.amount || 0),
      0
    );

const getGoldenDragonCustomerId = account => {
  const password =
    String(account?.password || '');

  return password.startsWith('CHANGED:')
    ? password.slice('CHANGED:'.length)
    : password;
};

const hasChangedPassword = account =>
  String(account?.password || '')
    .startsWith('CHANGED:');

export default function GoldenDragonPanel({
  session,
  sessionId
}) {
  const { t } = useHubLocale();
  const activeSessionId =
    session?.id || sessionId;

  const [searchType, setSearchType] =
    useState('Name');

  const [query, setQuery] =
    useState('');

  const [activeView, setActiveView] =
    useState('customer');

  const [accounts, setAccounts] =
    useState([]);

  const [selected, setSelected] =
    useState(null);

  const [history, setHistory] =
    useState([]);

  const [reportCustomerId, setReportCustomerId] =
    useState('');

  const [reportHistory, setReportHistory] =
    useState([]);

  const [reportAccount, setReportAccount] =
    useState(null);

  const [modal, setModal] =
    useState(null);

  const [form, setForm] =
    useState({});

  const [notice, setNotice] =
    useState(null);

  // --- ORION STARS EQUIVALENT ALIGNMENT: SESSION END SYNCHRONIZATION ---
  const [forceSessionEnd, setForceSessionEnd] = useState(false);

  // DERIVED STATE: Tracks and handles immediate lock screen termination
  const isSessionEnded = forceSessionEnd || !activeSessionId;

  // --- SYNCHRONIZATION EFFECT: TRACKS CROSS-WINDOW STORAGE EVAPORATION ---
  useEffect(() => {
    const handleSessionUpdate = (event) => {
      const updatedSession = event?.detail;
      if (!updatedSession || updatedSession.id !== activeSessionId) {
        setForceSessionEnd(true);
      } else if (updatedSession.status && updatedSession.status !== 'active') {
        setForceSessionEnd(true);
      }
    };

    const handleStorageChange = (event) => {
      if (event.key === 'casino_trainer_session') {
        if (!event.newValue) {
          setForceSessionEnd(true);
        } else {
          try {
            const currentSession = JSON.parse(event.newValue);
            if (
              currentSession.id !== activeSessionId ||
              currentSession.status !== 'active'
            ) {
              setForceSessionEnd(true);
            }
          } catch (error) {
            console.error('Failed to process updated session token:', error);
          }
        }
      }
    };

    window.addEventListener(
      'casino_trainer_session_update',
      handleSessionUpdate
    );
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener(
        'casino_trainer_session_update',
        handleSessionUpdate
      );
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [activeSessionId]);

  useEffect(() => {
    if (!activeSessionId || isSessionEnded) return;

    let mounted = true;

    const pollSessionStatus = async () => {
      try {
        const response = await getSessionById(activeSessionId);
        if (
          mounted &&
          response.data?.status &&
          response.data.status !== 'active'
        ) {
          setForceSessionEnd(true);
        }
      } catch (err) {
        console.error('Failed to verify session status', err);
      }
    };

    pollSessionStatus();
    const interval = setInterval(pollSessionStatus, 3000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [activeSessionId, isSessionEnded]);

  const selectedCustomerId =
    selected?.customer_id;

  const goldenHistory =
    history.filter(item =>
      item.game === GAME ||
      item.description?.includes(GAME)
    );

  const selectedEntriesDollars =
    getEntriesDollars(goldenHistory);

  const goldenReportHistory =
    reportHistory.filter(item =>
      item.game === GAME ||
      item.description?.includes(GAME)
    );

  const reportTotalPurchase =
    goldenReportHistory
      .filter(item =>
        item.type ===
        'GAME ADD CREDITS'
      )
      .reduce(
        (total, item) =>
          total + Number(item.amount || 0),
        0
      );

  const reportTotalRedeem =
    goldenReportHistory
      .filter(item =>
        item.type ===
        'GAME WITHDRAW CREDITS'
      )
      .reduce(
        (total, item) =>
          total + Number(item.amount || 0),
        0
      );

  const visibleAccounts =
    useMemo(() => {
      const term =
        query.trim().toLowerCase();

      if (
        !term ||
        searchType === 'Mobile ID'
      ) {
        return accounts;
      }

      return accounts.filter(account => {
        if (searchType === 'Customer ID') {
          return getGoldenDragonCustomerId(
            account
          )
            .toLowerCase()
            .includes(term);
        }

        const first =
          account.customer?.first_name ||
          '';
        const last =
          account.customer?.last_name ||
          '';

        return `${first} ${last}`
          .toLowerCase()
          .includes(term);
      });
    }, [accounts, query, searchType]);

  const fetchAccounts =
    useCallback(async () => {
      if (isSessionEnded || !activeSessionId) return;
      const response =
        await searchGameAccounts(
          activeSessionId,
          'Golden-Dragon',
          searchType === 'Mobile ID'
            ? query
            : ''
        );

      setAccounts(response.data);
    }, [
      activeSessionId,
      query,
      searchType,
      isSessionEnded
    ]);

  const fetchHistory =
    useCallback(async () => {
      if (!selectedCustomerId || isSessionEnded || !activeSessionId) {
        setHistory([]);
        return;
      }

      const response =
        await getGameAccountHistory(
          activeSessionId,
          selectedCustomerId,
          GAME
        );

      setHistory(response.data);
    }, [
      activeSessionId,
      selectedCustomerId,
      isSessionEnded
    ]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchAccounts();
    }, 200);

    return () =>
      clearTimeout(timeout);
  }, [fetchAccounts]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchHistory();
    }, 0);

    return () =>
      clearTimeout(timeout);
  }, [fetchHistory]);

  const openModal = name => {
    setNotice(null);
    setModal(name);
    setForm({});
  };

  const [
    playerInGameMessage,
    setPlayerInGameMessage
  ] = useState('');

  const closeModal = () => {
    setModal(null);
    setForm({});
  };

  const updateForm = (key, value) => {
    setForm(current => ({
      ...current,
      [key]: value
    }));
  };

  const showNotice = (
    title,
    message
  ) => {
    setNotice({
      title,
      message
    });
  };

  const refreshSelected = async updated => {
    await fetchAccounts();
    await fetchHistory();

    if (updated && selected) {
      setSelected(current => ({
        ...current,
        balance: updated.balance,
        game_wallet_balance:
          updated.game_wallet_balance
      }));
    }
  };

  const saveCustomer = async () => {
    if (isSessionEnded || !activeSessionId) {
      closeModal();
      return;
    }

    const firstName =
      String(form.firstName || '').trim();

    if (!firstName) return;

    const response =
      await createGameAccount(
      activeSessionId,
      GAME,
      {
        customerName: firstName,
        gameUsername: createMobileId(),
        password: createMobilePassword()
      }
    );

    setModal('saved');

    const accountsResponse =
      await searchGameAccounts(
        activeSessionId,
        'Golden-Dragon',
        ''
      );

    setAccounts(accountsResponse.data);

    const createdAccount =
      accountsResponse.data.find(
        account =>
          account.id ===
          response.data.id
      );

    if (createdAccount) {
      setSelected(createdAccount);
    }
  };

  const runMoneyAction = async () => {
    if (isSessionEnded || !activeSessionId || !selected) {
      closeModal();
      return;
    }

    try {
      if (modal === 'purchase') {
        const value =
          Number(form.amount || 0);
        const gameWalletBalance =
          Number(
            selected.game_wallet_balance || 0
          );

        if (value > gameWalletBalance) {
          showNotice(
            'Message',
            'Purchase amount exceeds game loading balance'
          );
          return;
        }

        const response =
          await rechargeGameAccount(
            selected.id,
            value
          );

        closeModal();
        refreshSelected(response.data);
      }

      if (modal === 'redeem') {
        const value =
          Number(form.amount || 0);

        if (
          value >
          Number(selected.balance || 0)
        ) {
          showNotice(
            'Message',
            'Redeem amount exceeds winnings balance'
          );
          return;
        }

        const response =
          await redeemGameAccount(
            selected.id,
            value
          );

        closeModal();
        refreshSelected(response.data);
      }
    } catch (err) {
      if (isPlayerInGameError(err)) {
        closeModal();
        setPlayerInGameMessage(err.response.data.error);
        return;
      }

      showNotice(
        'Message',
        hubServerMessage(err.response?.data?.error, hubMessage('Action could not be completed'))
      );
    }
  };

  const resetPasswordToDefault =
    async () => {
      if (isSessionEnded || !activeSessionId || !selected) {
        closeModal();
        return;
      }

      const customerId =
        getGoldenDragonCustomerId(
          selected
        );

      try {
        const response =
          await resetGamePassword(
            selected.id,
            customerId
          );

        setSelected(current => ({
          ...current,
          password:
            response.data.password
        }));

        closeModal();
        showNotice(
          'Message',
          'Password reset successfully'
        );
        await fetchAccounts();
      } catch (err) {
        showNotice(
          'Message',
          hubServerMessage(err.response?.data?.error, hubMessage('Password reset failed'))
        );
      }
    };

  const runReportSearch = async () => {
    if (isSessionEnded || !activeSessionId) return;

    const term =
      reportCustomerId.trim();

    const account =
      accounts.find(item =>
        getGoldenDragonCustomerId(
          item
        ) === term
      );

    setReportAccount(account || null);

    if (!account) {
      setReportHistory([]);
      return;
    }

    const response =
      await getGameAccountHistory(
        activeSessionId,
        account.customer_id,
        GAME
      );

    setReportHistory(response.data);
  };

  // --- ORION STARS INTERACTION SYNC: FULL SCREEN TIMEOUT MASK ---
  if (isSessionEnded) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-900 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-700/50 bg-slate-950 p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-2xl text-amber-500 animate-pulse">
            ⏳
          </div>
          <h3 className="text-xl font-bold text-slate-100">
            {t("Training Session Ended")}
          </h3>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            {t("The simulation ended or was closed from the main dashboard. Operations are locked.")}
          </p>
          <button
            type="button"
            onClick={() => window.close()}
            className="mt-6 w-full rounded-xl bg-slate-800 py-3 text-sm font-semibold text-slate-200 border border-slate-700 transition hover:bg-slate-700 active:scale-[0.98]"
          >
            {t("Close This Window")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="golden-dragon min-h-screen bg-[#e8e8e8] text-sm text-black [color-scheme:light]">
      <PlayerInGameModal
        message={playerInGameMessage}
        onClose={() => setPlayerInGameMessage('')}
      />
      <header className="flex h-11 items-center justify-between bg-[#173954] px-5 text-white">
        <div className="text-xl">
          {t("Golden Dragon POS")}
          {' '}
          <span className="text-sm">
             {t("(Release) /")}
            {' '}
            {activeView === 'reports'
              ? t("Reports / Transaction Report")
              : t("Customer Account / Customer Account")}
          </span>
        </div>

        <div className="flex items-center gap-5">
          <span className="rounded-full bg-[#2c668f] px-4 py-2 text-xs">
            {t("Welcome ~ Dragons Drawer 3")}
          </span>
          <span>English</span>
          <span className="rounded-full bg-[#2c668f] px-4 py-2 text-xs">
            {t("KIOSK: Dragons Luck (8093768)")}
          </span>
        </div>
      </header>

      <div className="m-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-1 text-cyan-700">
        {t("Please be advised that the following behaviors are NOT allowed on GD. Any violation will lead to terminate the account immediately!")}
      </div>

      <div className="grid grid-cols-[210px_1fr] gap-2 px-2">
        <aside className="border border-slate-300 bg-slate-100">
          <SidebarItem label={t("Drawer")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem
            label={t("Customer Account")}
            active={
              activeView === 'customer'
            }
            onClick={() =>
              setActiveView('customer')
            }
          />
          <SidebarItem
            label={t("Customer Account")}
            child
            active={
              activeView === 'customer'
            }
            onClick={() =>
              setActiveView('customer')
            }
          />
          <SidebarItem label={t("Customer Info")} child onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem label={t("Machine")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem
            label={t("Reports")}
            active={
              activeView === 'reports'
            }
            onClick={() =>
              setActiveView('reports')
            }
          />
          <SidebarItem
            label={t("Transaction Report")}
            child
            active={
              activeView === 'reports'
            }
            onClick={() =>
              setActiveView('reports')
            }
          />
          <SidebarItem label={t("Shift Report")} child onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem label={t("System Setup")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem label={t("Account Management")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem label={t("Logout")} />
          <SidebarItem label={t("GD platform news")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
          <SidebarItem label={t("OnlineWalletSetup")} onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })} />
        </aside>

        <main className="rounded border border-slate-300 bg-white shadow">
          {activeView === 'customer' ? (
          <section className="p-5">
            <div className="mb-4 flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h1 className="mb-3 text-2xl font-bold text-[#005a99]">
                  {t("Customer Information")}
                </h1>

                <div className="flex gap-1">
                  <select
                    aria-label={t("Search field")}
                    value={searchType}
                    onChange={event =>
                      setSearchType(
                        event.target.value
                      )
                    }
                    className="h-9 rounded border border-blue-400 bg-sky-200 px-3 font-semibold"
                  >
                    <option value="Name">{t("Name")}</option>
                    <option value="Driver License">{t("Driver License")}</option>
                    <option value="Customer ID">{t("Customer ID")}</option>
                    <option value="Mobile ID">{t("Mobile ID")}</option>
                    <option value="Phone">{t("Phone")}</option>
                  </select>

                  <input
                    aria-label={t("Search value")}
                    value={query}
                    onChange={event =>
                      setQuery(
                        event.target.value
                      )
                    }
                    className="h-9 w-48 rounded border border-slate-300 px-3"
                  />

                  <button
                    onClick={fetchAccounts}
                    className="h-9 rounded bg-[#0084bd] px-7 font-bold text-white"
                  >
                    {t("Search")}
                  </button>
                </div>
              </div>

              <button
                onClick={() =>
                  openModal('create')
                }
                className="mt-4 rounded bg-[#0084bd] px-5 py-3 font-bold text-white"
              >
                {t("New Customer")}
              </button>
            </div>

            <div className="overflow-hidden rounded border border-slate-200">
              <div className="grid grid-cols-2">
                <InfoRow
                  label={t("Driver License")}
                  value="-"
                />
                <InfoRow
                  label={t("Internet Time")}
                  value="00:00:00"
                />
                <InfoRow
                  label={t("Customer ID")}
                  value={
                    selected
                      ? getGoldenDragonCustomerId(
                          selected
                        )
                      :
                    '-'
                  }
                  highlight
                />
                <InfoRow
                  label={t("Entries")}
                  value={toDragonCredits(
                    selectedEntriesDollars
                  )}
                />
                <InfoRow
                  label={t("Name")}
                  value={
                    selected?.customer
                      ?.first_name || '-'
                  }
                />
                <InfoRow
                  label={t("Winnings")}
                  value={toDragonCredits(
                    selected?.balance
                  )}
                />
                <InfoRow
                  label={t("Phone")}
                  value=""
                />
                <InfoRow
                  label={t("Account Type")}
                  value={
                    selected ? 'Pos' : '-'
                  }
                />
                <InfoRow
                  label={t("Mobile ID")}
                  value={
                    selected?.game_username ||
                    '-'
                  }
                />
                <InfoRow
                  label={t("Mobile Password")}
                  value={renderMobilePassword({
                    selected,
                    openModal,
                    t,
                  })}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div className="flex gap-2">
                <button
                  onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })}
                  className="rounded bg-[#0084bd] px-4 py-2 font-bold text-white"
                >
                  {t("Gift History")}
                </button>
                <button
                  onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })}
                  className="rounded bg-[#0084bd] px-4 py-2 font-bold text-white"
                >
                  {t("Game History")}
                </button>
                <button
                  onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })}
                  className="rounded bg-[#0084bd] px-4 py-2 font-bold text-white"
                >
                  {t("Edit Customer")}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  disabled={!selected}
                  onClick={() =>
                    openModal('redeem')
                  }
                  className="rounded bg-red-700 px-5 py-2 font-bold text-white disabled:bg-slate-300"
                >
                  {t("Redeem")}
                </button>
                <button
                  disabled={!selected}
                  onClick={() =>
                    openModal('purchase')
                  }
                  className="rounded bg-violet-700 px-5 py-2 font-bold text-white disabled:bg-slate-300"
                >
                  {t("Purchase")}
                </button>
                <button
                  onClick={() => setNotice({ title: 'Not Available', message: 'This feature is unavailable in the simulation.' })}
                  className="rounded bg-slate-500 px-5 py-2 font-bold text-white"
                >
                  {t("Revert Purchase")}
                </button>
              </div>
            </div>

            <section className="mt-5 rounded border border-slate-300 bg-slate-50 p-3">
              <table role="table" className="w-full text-center">
                <thead role="rowgroup">
                  <tr role="row" className="bg-[#0084bd] text-white">
                    <th role="columnheader" className="py-2"></th>
                    <th role="columnheader">{t("Mobile ID")}</th>
                    <th role="columnheader">{t("Name")}</th>
                    <th role="columnheader">{t("Entries")}</th>
                    <th role="columnheader">{t("Winnings")}</th>
                    <th role="columnheader">{t("Status")}</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {visibleAccounts.map(account => (
                    <tr role="row"
                      key={account.id}
                      className="border-b border-slate-300"
                    >
                      <td role="cell" className="py-2">
                        <button
                          onClick={() =>
                            setSelected(account)
                          }
                          className="rounded bg-[#0084bd] px-4 py-2 font-bold text-white"
                        >
                          {t("Select")}
                        </button>
                      </td>
                      <td role="cell" data-label={t("Mobile ID")}>
                        {account.game_username}
                      </td>
                      <td role="cell" data-label={t("Name")}>
                        {
                          account.customer
                            ?.first_name
                        }
                      </td>
                      <td role="cell" data-label={t("Entries")}>0</td>
                      <td role="cell" data-label={t("Winnings")}>
                        {toDragonCredits(
                          account.balance
                        )}
                      </td>
                      <td role="cell" data-label={t("Status")}>{t("Active")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </section>
          ) : (
            <TransactionReportView
              customerId={
                reportCustomerId
              }
              setCustomerId={
                setReportCustomerId
              }
              runReportSearch={
                runReportSearch
              }
              reportAccount={
                reportAccount
              }
              reportHistory={
                goldenReportHistory
              }
              totalPurchase={
                reportTotalPurchase
              }
              totalRedeem={
                reportTotalRedeem
              }
            />
          )}
        </main>
      </div>

      {modal && (
        <GoldenDragonModal
          modal={modal}
          form={form}
          history={goldenHistory}
          selected={selected}
          gameWalletBalance={Number(
            selected?.game_wallet_balance ??
            accounts[0]?.game_wallet_balance ??
            0
          )}
          closeModal={closeModal}
          updateForm={updateForm}
          saveCustomer={saveCustomer}
          runMoneyAction={runMoneyAction}
          resetPasswordToDefault={
            resetPasswordToDefault
          }
        />
      )}

      {notice && (
        <MessageDialog
          title={t(notice.title)}
          message={t(notice.message)}
          onClose={() =>
            setNotice(null)
          }
        />
      )}
    </div>
  );
}

function renderMobilePassword({
  selected,
  openModal,
  t,
}) {
  if (!selected) return '-';

  if (!hasChangedPassword(selected)) {
    return getGoldenDragonCustomerId(
      selected
    );
  }

  return (
    <button
      onClick={() =>
        openModal('resetPassword')
      }
      className="rounded bg-[#0084bd] px-8 py-2 font-bold text-white"
    >
      {t("Reset")}
    </button>
  );
}

function SidebarItem({
  label,
  child = false,
  active = false,
  onClick
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full border-b border-slate-300 px-5 py-3 text-left font-semibold ${
        child ? 'pl-11' : ''
      } ${
        active && !child
          ? 'bg-cyan-300'
          : active && child
            ? 'bg-red-100 text-red-700'
            : ''
      }`}
    >
      {label}
    </button>
  );
}

function TransactionReportView({
  customerId,
  setCustomerId,
  runReportSearch,
  reportAccount,
  reportHistory,
  totalPurchase,
  totalRedeem
}) {
  const { t, intlLocale } = useHubLocale();
  const periodStart =
    '2026-05-11 05:00:00';
  const periodEnd =
    '2026-05-18 05:00:00';

  return (
    <section className="space-y-2 bg-[#e8e8e8] p-2">
      <div className="rounded border border-slate-300 bg-white p-5 shadow">
        <h1 className="mb-3 border-b border-slate-200 pb-2 text-2xl font-bold text-[#005a99]">
          {t("Transaction Search Rule")}
        </h1>

        <div className="space-y-4">
          <label className="flex items-center gap-3">
            <span className="w-20 font-bold">
              {t("Customer :")}
            </span>
            <input
              value={customerId}
              onChange={event =>
                setCustomerId(
                  event.target.value
                )
              }
              className="h-9 w-48 rounded border border-slate-300 px-3"
            />
          </label>

          <div className="flex items-center gap-3">
            <span className="w-20 font-bold">
              {t("Period * :")}
            </span>
            <input
              value={periodStart}
              readOnly
              className="h-9 w-48 rounded border border-slate-300 px-3"
            />
            <span>~</span>
            <input
              value={periodEnd}
              readOnly
              className="h-9 w-48 rounded border border-slate-300 px-3"
            />
            <button
              onClick={runReportSearch}
              className="h-9 rounded bg-[#0084bd] px-6 font-bold text-white"
            >
              {t("Reports")}
            </button>
          </div>

          <p className="font-bold">
            {t("Period Limit : Max. Time Period 31 days.")}
          </p>

          <div className="flex gap-2">
            {[
              'Today',
              'Yesterday',
              'This Week',
              'Last Week'
            ].map(label => (
              <button
                key={label}
                className="rounded bg-[#0084bd] px-6 py-2 font-bold text-white"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded border border-slate-300 bg-white p-5 shadow">
        <h2 className="mb-3 border-b border-slate-200 pb-2 text-2xl font-bold text-[#005a99]">
          {t("Transaction Summary")}
        </h2>

        <p className="mb-2">
          {periodStart}
          {' '}
          ~
          {' '}
          {periodEnd}
        </p>

        <table role="table" className="w-full text-center">
          <thead role="rowgroup" className="bg-[#3699c6] text-white">
            <tr role="row">
              <th role="columnheader" className="py-2">
                {t("Total Purchase")}
              </th>
              <th role="columnheader">{t("POS Purchase")}</th>
              <th role="columnheader">{t("Reloader Purchase")}</th>
              <th role="columnheader">{t("Online Purchase")}</th>
              <th role="columnheader">{t("Daily Comps")}</th>
              <th role="columnheader">{t("Special Comps")}</th>
              <th role="columnheader">{t("Free Entries")}</th>
              <th role="columnheader">{t("Total Redeem")}</th>
              <th role="columnheader">{t("Online Redeem")}</th>
              <th role="columnheader">{t("Reverse")}</th>
              <th role="columnheader">{t("Gross Net")}</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row" className="border border-slate-200">
              <td role="cell" data-label={t("Total Purchase")} className="py-2 text-cyan-600">
                ${totalPurchase.toFixed(2)}
              </td>
              <td role="cell" data-label={t("POS Purchase")}>${totalPurchase.toFixed(2)}</td>
              <td role="cell" data-label={t("Reloader Purchase")}>$0.00</td>
              <td role="cell" data-label={t("Online Purchase")}>$0.00</td>
              <td role="cell" data-label={t("Daily Comps")}>$0.00</td>
              <td role="cell" data-label={t("Special Comps")}>$0.00</td>
              <td role="cell" data-label={t("Free Entries")}>$0.00</td>
              <td role="cell" data-label={t("Total Redeem")} className="text-orange-600">
                ${totalRedeem.toFixed(2)}
              </td>
              <td role="cell" data-label={t("Online Redeem")} className="text-orange-600">
                $0.00
              </td>
              <td role="cell" data-label={t("Reverse")} className="text-orange-600">
                $0.00
              </td>
              <td role="cell" data-label={t("Gross Net")}>
                $
                {(
                  totalPurchase -
                  totalRedeem
                ).toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="rounded border border-slate-300 bg-white p-5 shadow">
        <h2 className="mb-3 border-b border-slate-200 pb-2 text-2xl font-bold text-[#005a99]">
          {t("Transaction Detail Reports")}
        </h2>

        <table role="table" className="w-full text-center">
          <thead role="rowgroup" className="bg-[#3699c6] text-white">
            <tr role="row">
              <th role="columnheader" className="py-2">
                {t("Time")}
              </th>
              <th role="columnheader">{t("Station")}</th>
              <th role="columnheader">{t("Customer ID")}</th>
              <th role="columnheader">{t("Customer Name")}</th>
              <th role="columnheader">{t("Type")}</th>
              <th role="columnheader">{t("Amount")}</th>
              <th role="columnheader">{t("Comps")}</th>
              <th role="columnheader">{t("Free")}</th>
              <th role="columnheader">{t("Order ID")}</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {reportHistory.map(item => (
              <tr role="row"
                key={item.id}
                className="border-b border-slate-200 odd:bg-white even:bg-slate-100"
              >
                <td role="cell" data-label={t("Time")} className="py-2">
                  {formatDateTime(
                    item.acceptedAt ||
                    item.created_at, intlLocale
                  )}
                </td>
                <td role="cell" data-label={t("Station")}>{t("Dragons Luck")}</td>
                <td role="cell" data-label={t("Customer ID")}>
                  {reportAccount
                    ? getGoldenDragonCustomerId(
                        reportAccount
                      )
                    : customerId}
                </td>
                <td role="cell" data-label={t("Customer Name")}>
                  {
                    reportAccount?.customer
                      ?.first_name
                  }
                </td>
                <td role="cell" data-label={t("Type")}>
                  {item.type ===
                  'GAME WITHDRAW CREDITS'
                    ? t("Redeem")
                    : t("Purchase")}
                </td>
                <td role="cell" data-label={t("Amount")}>${item.amount ?? 0}</td>
                <td role="cell" data-label={t("Comps")}>$0</td>
                <td role="cell" data-label={t("Free")}>$0</td>
                <td role="cell" data-label={t("Order ID")}>{item.operationCode}</td>
              </tr>
            ))}

            {reportHistory.length === 0 && (
              <tr role="row">
                <td role="cell"
                  colSpan="9"
                  className="py-8 text-slate-500"
                >
                  {t("No transaction records found")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function InfoRow({
  label,
  value,
  highlight = false
}) {
  return (
    <div className="grid grid-cols-[1fr_1fr] border-b border-slate-200 px-6 py-3">
      <span className="text-right font-bold">
        {label}
        {' '}
        :
      </span>
      <span
        className={`pl-3 font-semibold ${
          highlight
            ? 'text-orange-600'
            : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function GoldenDragonModal({
  modal,
  form,
  history,
  selected,
  gameWalletBalance,
  closeModal,
  updateForm,
  saveCustomer,
  runMoneyAction,
  resetPasswordToDefault
}) {
  const { t, intlLocale } = useHubLocale();
  const winningsDollars =
    Number(selected?.balance || 0);

  const addAmount = value => {
    const next =
      Number(form.amount || 0) + value;

    updateForm(
      'amount',
      modal === 'redeem'
        ? Math.min(
            winningsDollars,
            next
          )
        : next
    );
  };

  return (
    <div className="golden-dragon-dialog fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-4">
      <div className="w-full max-w-4xl rounded bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-xl font-bold text-[#005a99]">
            {modal === 'create' &&
              t("New/Update Customer")}
            {modal === 'saved' && t("Message")}
            {modal === 'purchase' && t("Purchase")}
            {modal === 'redeem' && t("Redeem")}
            {modal === 'resetPassword' &&
              t("Message")}
            {modal === 'history' &&
              t("Game History")}
          </h2>

          <button
            onClick={closeModal}
            aria-label={t("Close")}
            className="text-2xl font-bold"
          >
            x
          </button>
        </div>

        {modal === 'create' && (
          <div className="p-8">
            <div className="mx-auto grid max-w-2xl grid-cols-2 gap-4">
              <label className="contents">
                <span className="text-right font-bold">
                  {t("First Name")}
                </span>
                <input
                  value={form.firstName || ''}
                  onChange={event =>
                    updateForm(
                      'firstName',
                      event.target.value
                    )
                  }
                  className="rounded border border-slate-300 px-3 py-2"
                />
              </label>

              {[
                'Pin ID',
                'Driver License',
                'Birthday',
                'Last Name',
                'Phone',
                'Mail'
              ].map(label => (
                <div
                  key={label}
                  className="contents"
                >
                  <span className="text-right font-bold">
                    {label}
                  </span>
                  <input
                    disabled
                    className="rounded border border-slate-200 bg-slate-50 px-3 py-2"
                  />
                </div>
              ))}
            </div>

            <KeyboardMock />

            <div className="mt-4 flex justify-center gap-5">
              <button
                onClick={saveCustomer}
                className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white"
              >
                {t("Save")}
              </button>
              <button
                onClick={closeModal}
                className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white"
              >
                {t("Cancel")}
              </button>
            </div>
          </div>
        )}

        {modal === 'saved' && (
          <div>
            <div className="border-b px-8 py-6">
              {t("Saved successfully")}
            </div>
            <div className="flex justify-end p-5">
              <button
                onClick={closeModal}
                className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white"
              >
                {t("OK")}
              </button>
            </div>
          </div>
        )}

        {(modal === 'purchase' || modal === 'redeem') && (
          <div className="space-y-5 p-8">
            <RedeemRow
              label={t("Customer ID")}
              value={getGoldenDragonCustomerId(
                selected
              )}
            />
            <RedeemRow
              label={t("Winnings")}
              value={`${toDragonCredits(
                winningsDollars
              )} ($${toCurrency(
                winningsDollars
              )})`}
            />
            <RedeemRow
              label={t("Game Loading Balance")}
              value={`$ ${toCurrency(
                gameWalletBalance
              )}`}
            />

            <div className="grid grid-cols-[140px_1fr] items-center border-b border-dashed border-slate-300 pb-4">
              <span className="text-right font-bold">
                {modal === 'redeem'
                  ? t("Redeem Amount")
                  : t("Purchase Amount")}
              </span>
              <div className="flex items-center gap-4 pl-4">
                <span className="font-bold text-cyan-600">
                  $
                  {' '}
                  {toCurrency(
                    Number(form.amount || 0)
                  )}
                </span>
                <button
                  onClick={() =>
                    updateForm('amount', 0)
                  }
                  className="rounded bg-red-600 px-5 py-2 font-bold text-white"
                >
                  {t("CLEAR")}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-[140px_1fr] items-center border-b border-dashed border-slate-300 pb-4">
              <span className="text-right font-bold">
                {modal === 'redeem'
                  ? t("Redeem Select")
                  : t("Purchase Select")}
              </span>
              <div className="flex flex-wrap gap-2 pl-4">
                {[1, 5, 10, 20, 50, 100].map(value => (
                  <button
                    key={value}
                    onClick={() =>
                      addAmount(value)
                    }
                    disabled={
                      modal === 'redeem' &&
                      Number(form.amount || 0) + value >
                        winningsDollars
                    }
                    className="rounded bg-[#0084bd] px-7 py-2 font-bold text-white disabled:bg-slate-300"
                  >
                    $
                    {value}
                  </button>
                ))}
                {modal === 'redeem' && (
                  <button
                    onClick={() =>
                      updateForm(
                        'amount',
                        winningsDollars
                      )
                    }
                    disabled={
                      winningsDollars <= 0
                    }
                    className="rounded bg-[#0084bd] px-7 py-2 font-bold text-white disabled:bg-slate-300"
                  >
                    {t("Max")}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-center gap-5">
              <button
                onClick={runMoneyAction}
                disabled={
                  Number(form.amount || 0) <= 0 ||
                  (modal === 'redeem' &&
                    Number(form.amount || 0) >
                      winningsDollars)
                }
                className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white disabled:bg-slate-300"
              >
                {t("Save")}
              </button>
              <button
                onClick={closeModal}
                className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white"
              >
                {t("Cancel")}
              </button>
            </div>
          </div>
        )}

        {modal === 'resetPassword' && (
          <div>
            <div className="border-b px-8 py-6">
              {t("Reset password to Customer ID?")}
            </div>
            <div className="flex justify-end gap-4 p-5">
              <button
                onClick={closeModal}
                className="rounded bg-slate-500 px-8 py-3 font-bold text-white"
              >
                {t("Cancel")}
              </button>
              <button
                onClick={
                  resetPasswordToDefault
                }
                className="rounded bg-[#0084bd] px-8 py-3 font-bold text-white"
              >
                {t("OK")}
              </button>
            </div>
          </div>
        )}

        {modal === 'history' && (
          <div className="max-h-130 overflow-auto p-5">
            <table role="table" className="w-full text-left">
              <thead role="rowgroup" className="bg-[#0084bd] text-white">
                <tr role="row">
                  <th role="columnheader" className="px-3 py-2">
                    {t("Type")}
                  </th>
                  <th role="columnheader" className="px-3 py-2">
                    {t("Amount")}
                  </th>
                  <th role="columnheader" className="px-3 py-2">
                    {t("Date")}
                  </th>
                  <th role="columnheader" className="px-3 py-2">
                    {t("Manager")}
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {history.map(item => (
                  <tr role="row"
                    key={item.id}
                    className="border-b"
                  >
                    <td role="cell" data-label={t("Type")} className="px-3 py-2">
                      {t(item.type)}
                    </td>
                    <td role="cell" data-label={t("Amount")} className="px-3 py-2 font-semibold">
                      {item.amount ?? '-'}
                    </td>
                    <td role="cell" data-label={t("Date")} className="px-3 py-2">
                      {formatDateTime(
                        item.acceptedAt ||
                        item.created_at, intlLocale
                      )}
                    </td>
                    <td role="cell" data-label={t("Manager")} className="px-3 py-2">
                      {item.manager}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function RedeemRow({
  label,
  value
}) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-center border-b border-dashed border-slate-300 pb-4">
      <span className="text-right font-bold">
        {label}
      </span>
      <span className="pl-4 font-semibold">
        {value}
      </span>
    </div>
  );
}

function MessageDialog({
  title,
  message,
  onClose
}) {
  const { t } = useHubLocale();
  return (
    <div className="golden-dragon-dialog fixed inset-0 z-60 flex items-start justify-center bg-black/50 pt-16">
      <div className="w-full max-w-lg rounded bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-lg">
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label={t("Close")}
            className="text-xl"
          >
            x
          </button>
        </div>
        <div className="border-b px-8 py-6">
          {message}
        </div>
        <div className="flex justify-end p-5">
          <button
            onClick={onClose}
            className="rounded bg-[#0084bd] px-10 py-3 font-bold text-white"
          >
            {t("OK")}
          </button>
        </div>
      </div>
    </div>
  );
}

function KeyboardMock() {
  const { t } = useHubLocale();
  const keys = [
    '`',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    '0',
    '-',
    '=',
    'Bksp',
    'Tab',
    'q',
    'w',
    'e',
    'r',
    't',
    'y',
    'u',
    'i',
    'o',
    'p',
    '[',
    ']',
    '\\',
    'a',
    's',
    'd',
    'f',
    'g',
    'h',
    'j',
    'k',
    'l',
    ';',
    "'",
    'Enter',
    'Shift',
    'z',
    'x',
    'c',
    'v',
    'b',
    'n',
    'm',
    ',',
    '.',
    '/',
    'Shift'
  ];

  return (
    <div className="mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-1 rounded border border-sky-200 bg-sky-100 p-2">
      {keys.map((key, index) => (
        <span
          key={`${key}-${index}`}
          className="min-w-9 rounded bg-sky-600 px-3 py-2 text-center font-bold text-white"
        >
          {key}
        </span>
      ))}
      <span className="rounded bg-cyan-500 px-4 py-2 font-bold text-white">
        {t("Accept")}
      </span>
      <span className="w-60 rounded bg-sky-600 px-4 py-2" />
      <span className="rounded bg-cyan-500 px-4 py-2 font-bold text-white">
        {t("Cancel")}
      </span>
    </div>
  );
}
