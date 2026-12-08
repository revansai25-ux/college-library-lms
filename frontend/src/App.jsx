import React, { useEffect, useRef, useState } from 'react';
import { api, onApiActivity } from './api';
import CatalogTab from './components/CatalogTab';
import LoansTab from './components/LoansTab';
import ReservationsTab from './components/ReservationsTab';
import MembersTab from './components/MembersTab';
import FinesTab from './components/FinesTab';
import SuppliersTab from './components/SuppliersTab';
import ReportsTab from './components/ReportsTab';
import DashboardCharts from './components/DashboardCharts';
import SqlInspectorDrawer from './components/SqlInspectorDrawer';

const TABS = [
  { id: 'catalog', label: '1. Catalog & Copies' },
  { id: 'loans', label: '2. Loans & Returns' },
  { id: 'reservations', label: '3. Reservations' },
  { id: 'members', label: '4. Members & Phones' },
  { id: 'fines', label: '5. Fines' },
  { id: 'suppliers', label: '6. Suppliers & Stock' },
  { id: 'reports', label: '7. SQL Reports & Views' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('catalog');
  const [role, setRole] = useState('librarian');
  const [members, setMembers] = useState([]);
  const [librarians, setLibrarians] = useState([]);
  const [activeMemberId, setActiveMemberId] = useState(1);
  const [activeLibrarianId, setActiveLibrarianId] = useState(1);
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [showCharts, setShowCharts] = useState(false);
  const [sqlLog, setSqlLog] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [banner, setBanner] = useState(null);
  const telemetryTimer = useRef(null);

  const notify = (type, message) => {
    setBanner({ type, message });
  };

  const refreshTelemetry = async () => {
    try {
      const [sqlEntries, auditEntries] = await Promise.all([
        api.getSqlLog(),
        api.getAuditLog(),
      ]);
      setSqlLog(sqlEntries);
      setAuditLog(auditEntries);
    } catch (_e) {
      // Ignore transient telemetry errors
    }
  };

  const loadCoreState = async () => {
    try {
      const [dash, chartData, memberRows, libRows] = await Promise.all([
        api.getDashboard(),
        api.getAnalytics(),
        api.getMembers(),
        api.getLibrarians(),
      ]);
      setDashboard(dash);
      setAnalytics(chartData);
      setMembers(memberRows);
      setLibrarians(libRows);
      if (memberRows.length > 0 && !memberRows.some((m) => m.member_id === activeMemberId)) {
        setActiveMemberId(memberRows[0].member_id);
      }
      if (libRows.length > 0 && !libRows.some((l) => l.librarian_id === activeLibrarianId)) {
        setActiveLibrarianId(libRows[0].librarian_id);
      }
      await refreshTelemetry();
    } catch (err) {
      notify('error', `Backend connection error: ${err.message}`);
    }
  };

  useEffect(() => {
    loadCoreState();
    onApiActivity(() => {
      clearTimeout(telemetryTimer.current);
      telemetryTimer.current = setTimeout(refreshTelemetry, 120);
    });
    return () => {
      onApiActivity(null);
      clearTimeout(telemetryTimer.current);
    };
  }, []);

  const handleClearSql = async () => {
    await api.clearSqlLog();
    setSqlLog([]);
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Reset database schema, views, triggers, stored procedures, and seed data?')) {
      return;
    }
    try {
      const res = await api.resetDemo();
      notify('success', res.message);
      await loadCoreState();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const visibleTabs =
    role === 'member'
      ? TABS.filter((t) => ['catalog', 'loans', 'reservations', 'members', 'fines'].includes(t.id))
      : TABS;

  return (
    <div>
      {/* Header & Role Selector */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">LMS</div>
          <div>
            <h1>College Library Management System</h1>
            <p>DBMS Mini Project (Modules 1–4) · PostgreSQL 19 + Express + React</p>
          </div>
        </div>

        <div className="role-bar">
          <div className="role-toggle">
            <button
              className={role === 'librarian' ? 'active' : ''}
              onClick={() => setRole('librarian')}
            >
              Librarian View
            </button>
            <button
              className={role === 'member' ? 'active' : ''}
              onClick={() => {
                setRole('member');
                if (activeTab === 'suppliers' || activeTab === 'reports') {
                  setActiveTab('catalog');
                }
              }}
            >
              Member View
            </button>
          </div>

          {role === 'librarian' ? (
            <select
              className="actor-select"
              value={activeLibrarianId}
              onChange={(e) => setActiveLibrarianId(Number(e.target.value))}
              title="Active Librarian Staff"
            >
              {librarians.map((lib) => (
                <option key={lib.librarian_id} value={lib.librarian_id}>
                  Staff: {lib.name}
                </option>
              ))}
            </select>
          ) : null}

          <select
            className="actor-select"
            value={activeMemberId}
            onChange={(e) => setActiveMemberId(Number(e.target.value))}
            title="Active Member Context (for 1-click reservations & member view)"
          >
            {members.map((m) => (
              <option key={m.member_id} value={m.member_id}>
                Member: #{m.member_id} {m.name} ({m.department})
              </option>
            ))}
          </select>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowCharts(!showCharts)}
          >
            {showCharts ? 'Hide Charts' : 'Visual Charts'}
          </button>

          {role === 'librarian' && (
            <button className="btn btn-secondary btn-sm" onClick={handleResetDemo}>
              Reset Demo DB
            </button>
          )}
        </div>
      </header>

      <main className="container">
        {/* Live KPI Strip derived from PostgreSQL Views & Tables */}
        {dashboard && (
          <section className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Catalog Titles</div>
              <div className="kpi-value">{dashboard.total_titles}</div>
              <div className="kpi-sub">{dashboard.total_copies} physical copies</div>
            </div>
            <div className="kpi-card good">
              <div className="kpi-label">Available Copies</div>
              <div className="kpi-value">{dashboard.available_copies}</div>
              <div className="kpi-sub">From AVAILABLE_COPIES view</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Active Loans</div>
              <div className="kpi-value">{dashboard.active_loans}</div>
              <div className="kpi-sub">Via CALL sp_issue_book</div>
            </div>
            <div className="kpi-card alert">
              <div className="kpi-label">Overdue Loans</div>
              <div className="kpi-value">{dashboard.overdue_loans}</div>
              <div className="kpi-sub">From OVERDUE_LOANS view</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">FIFO Waitlist Holds</div>
              <div className="kpi-value">{dashboard.active_reservations}</div>
              <div className="kpi-sub">Max 1 active per member/ISBN</div>
            </div>
            <div className="kpi-card alert">
              <div className="kpi-label">Unpaid Fines</div>
              <div className="kpi-value">
                Rs. {Number(dashboard.unpaid_fines_amount).toFixed(0)}
              </div>
              <div className="kpi-sub">{dashboard.unpaid_fines_count} unsettled fine(s)</div>
            </div>
          </section>
        )}

        {showCharts && <DashboardCharts analytics={analytics} />}

        {/* Navigation Tabs */}
        <nav className="nav-tabs">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              className={`nav-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* PostgreSQL Constraint / Trigger / Stored Procedure Feedback Banner */}
        {banner && (
          <div className={`banner ${banner.type}`}>
            <span>{banner.message}</span>
            <button onClick={() => setBanner(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        {/* Active Screen */}
        {activeTab === 'catalog' && (
          <CatalogTab
            role={role}
            activeMemberId={activeMemberId}
            notify={notify}
            onDataChanged={loadCoreState}
          />
        )}

        {activeTab === 'loans' && (
          <LoansTab
            role={role}
            activeMemberId={activeMemberId}
            activeLibrarianId={activeLibrarianId}
            members={members}
            librarians={librarians}
            notify={notify}
            onDataChanged={loadCoreState}
          />
        )}

        {activeTab === 'reservations' && (
          <ReservationsTab
            role={role}
            activeMemberId={activeMemberId}
            members={members}
            notify={notify}
            onDataChanged={loadCoreState}
          />
        )}

        {activeTab === 'members' && (
          <MembersTab
            role={role}
            activeMemberId={activeMemberId}
            notify={notify}
            onMembersUpdated={loadCoreState}
          />
        )}

        {activeTab === 'fines' && (
          <FinesTab
            role={role}
            activeMemberId={activeMemberId}
            notify={notify}
            onDataChanged={loadCoreState}
          />
        )}

        {activeTab === 'suppliers' && (
          <SuppliersTab role={role} notify={notify} onDataChanged={loadCoreState} />
        )}

        {activeTab === 'reports' && <ReportsTab notify={notify} />}
      </main>

      {/* Persistent Live PostgreSQL 19 SQL & Trigger Inspector Drawer */}
      <SqlInspectorDrawer
        sqlLog={sqlLog}
        auditLog={auditLog}
        onClearSql={handleClearSql}
        onRefresh={refreshTelemetry}
      />
    </div>
  );
}
