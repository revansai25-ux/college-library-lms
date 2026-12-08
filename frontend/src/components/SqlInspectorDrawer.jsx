import React, { useState } from 'react';

const CMD_COLORS = {
  SELECT: '#38bdf8',
  INSERT: '#34d399',
  UPDATE: '#fbbf24',
  DELETE: '#f87171',
  CALL: '#c084fc',
  EXPLAIN: '#22d3ee',
};

export default function SqlInspectorDrawer({
  sqlLog = [],
  auditLog = [],
  onClearSql,
  onRefresh,
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('sql'); // 'sql' | 'audit'

  const latestSql = sqlLog[0];

  return (
    <div className={`sql-drawer ${open ? 'open' : ''}`}>
      <div className="sql-drawer-bar" onClick={() => setOpen(!open)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', overflow: 'hidden' }}>
          <span className="sql-live-pill">LIVE DB</span>
          <strong style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
            PostgreSQL 19 Inspector ({sqlLog.length} SQL · {auditLog.length} Trigger/Proc Events)
          </strong>
          {!open && latestSql && (
            <span className="sql-preview-text">
              [{latestSql.command} · {latestSql.durationMs}ms] {latestSql.sql.replace(/\s+/g, ' ')}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            className="drawer-btn"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(!open);
            }}
          >
            {open ? 'Minimize ▼' : 'Expand Live SQL ▲'}
          </button>
        </div>
      </div>

      {open && (
        <div className="sql-drawer-body">
          <div className="sql-drawer-toolbar">
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                className={`drawer-tab ${tab === 'sql' ? 'active' : ''}`}
                onClick={() => setTab('sql')}
              >
                Parameterized SQL Stream ({sqlLog.length})
              </button>
              <button
                className={`drawer-tab ${tab === 'audit' ? 'active' : ''}`}
                onClick={() => setTab('audit')}
              >
                Trigger & Stored Procedure Audit Log ({auditLog.length})
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button className="drawer-btn" onClick={onRefresh}>
                Refresh
              </button>
              {tab === 'sql' && (
                <button className="drawer-btn" onClick={onClearSql}>
                  Clear Stream
                </button>
              )}
            </div>
          </div>

          {tab === 'sql' ? (
            <div className="sql-stream-list">
              {sqlLog.map((entry) => (
                <div
                  key={entry.id}
                  className={`sql-entry ${entry.error ? 'sql-entry-err' : ''}`}
                >
                  <div className="sql-entry-meta">
                    <span
                      className="sql-cmd-tag"
                      style={{ color: CMD_COLORS[entry.command] || '#a5b4fc' }}
                    >
                      {entry.command}
                    </span>
                    <span>{entry.durationMs} ms</span>
                    <span>{entry.rowCount} row(s)</span>
                    {entry.params?.length > 0 && (
                      <span className="sql-params">
                        params: {JSON.stringify(entry.params)}
                      </span>
                    )}
                    {entry.error && <span className="sql-err-tag">ERROR: {entry.error}</span>}
                  </div>
                  <pre>{entry.sql}</pre>
                </div>
              ))}
              {sqlLog.length === 0 && (
                <div style={{ color: '#94a3b8', padding: '0.75rem', fontSize: '0.82rem' }}>
                  Interact with any screen above to watch parameterized SQL execute in real time.
                </div>
              )}
            </div>
          ) : (
            <div className="sql-stream-list">
              {auditLog.map((a) => (
                <div key={a.audit_id} className="sql-entry">
                  <div className="sql-entry-meta">
                    <span className="sql-cmd-tag" style={{ color: '#c084fc' }}>
                      {a.source_name}
                    </span>
                    <span style={{ color: '#34d399' }}>{a.event_type}</span>
                    <span>table: {a.table_name}</span>
                    <span>{a.entity_ref}</span>
                  </div>
                  <div style={{ color: '#e2e8f0', fontSize: '0.81rem', marginTop: '3px' }}>
                    {a.details}
                  </div>
                </div>
              ))}
              {auditLog.length === 0 && (
                <div style={{ color: '#94a3b8', padding: '0.75rem', fontSize: '0.82rem' }}>
                  No trigger or stored procedure audit rows recorded yet. Issue, renew, or return a
                  loan to generate audit entries!
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
