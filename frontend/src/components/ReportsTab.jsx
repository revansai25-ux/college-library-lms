import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function ReportsTab({ notify }) {
  const [showcase, setShowcase] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState('view_available_copies');
  const [showSql, setShowSql] = useState(true);

  // Interactive Relational Division state
  const [categories, setCategories] = useState([]);
  const [divCategoryId, setDivCategoryId] = useState(1);
  const [divisionResult, setDivisionResult] = useState(null);

  // Live EXPLAIN ANALYZE state ('pushdown' | 'fts_gin')
  const [explainMode, setExplainMode] = useState('pushdown');
  const [explainDept, setExplainDept] = useState('AIML');
  const [explainTerm, setExplainTerm] = useState('Algorithms');
  const [explainData, setExplainData] = useState(null);

  const loadAll = async () => {
    try {
      const [reports, meta, divRes, expRes] = await Promise.all([
        api.getShowcaseReports(),
        api.getCatalogMeta(),
        api.getDivisionReport(divCategoryId),
        api.getExplainPlan({
          mode: explainMode,
          department: explainDept,
          term: explainTerm,
        }),
      ]);
      setShowcase(reports);
      setCategories(meta.categories);
      setDivisionResult(divRes);
      setExplainData(expRes);
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCategoryDivision = async (catId) => {
    setDivCategoryId(catId);
    try {
      const divRes = await api.getDivisionReport(catId);
      setDivisionResult(divRes);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const refreshExplain = async (nextMode, nextDept, nextTerm) => {
    try {
      const expRes = await api.getExplainPlan({
        mode: nextMode,
        department: nextDept,
        term: nextTerm,
      });
      setExplainData(expRes);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const activeReport =
    showcase.find((r) => r.id === selectedReportId) || showcase[0] || null;

  const renderGenericTable = (rows) => {
    if (!rows || rows.length === 0) {
      return <p className="muted">Query returned 0 rows.</p>;
    }
    const cols = Object.keys(rows[0]);
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {cols.map((col) => (
                <th key={col}>{col.replace(/_/g, ' ')}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx}>
                {cols.map((col) => (
                  <td key={col}>{row[col] === null ? 'NULL' : String(row[col])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div>
      {/* Section 1: 12 Syllabus SQL Reports, Views, Functions, GIN Search & Subqueries */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Modules 2 & 3 SQL Evidence Explorer (Views, UDF, GIN FTS, Aggregates, Division)
            </h2>
            <p className="card-subtitle">
              Select any of the 12 live reports below to run PostgreSQL 19 SQL and inspect its
              Relational Algebra expression.
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowSql(!showSql)}>
            {showSql ? 'Hide SQL & Algebra' : 'Show SQL & Algebra'}
          </button>
        </div>

        <div className="filter-bar">
          <select
            style={{ flex: '1 1 360px', fontWeight: 600 }}
            value={selectedReportId}
            onChange={(e) => setSelectedReportId(e.target.value)}
          >
            {showcase.map((r) => (
              <option key={r.id} value={r.id}>
                [{r.moduleTag}] {r.title} ({r.rowCount} rows)
              </option>
            ))}
          </select>
          <button className="btn btn-secondary btn-sm" onClick={loadAll}>
            Refresh Live Queries
          </button>
        </div>

        {activeReport && (
          <div>
            <div style={{ marginBottom: '0.6rem' }}>
              <span className="badge badge-indigo">{activeReport.moduleTag}</span>
              <span className="muted" style={{ marginLeft: '0.6rem' }}>
                {activeReport.description}
              </span>
            </div>

            {showSql && (
              <>
                <div className="algebra-box">
                  <strong>Relational Algebra:</strong> {activeReport.algebra}
                </div>
                <pre className="sql-box">{activeReport.sql}</pre>
              </>
            )}

            {renderGenericTable(activeReport.rows)}
          </div>
        )}
      </div>

      {/* Section 2: Interactive Relational Division + Dual-Mode Live EXPLAIN ANALYZE */}
      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Interactive Relational Division (÷) Tester</h3>
              <p className="card-subtitle">
                Finds members who have borrowed <strong>EVERY</strong> book in the selected category
                using double <code>NOT EXISTS</code>.
              </p>
            </div>
            <select
              value={divCategoryId}
              onChange={(e) => handleCategoryDivision(Number(e.target.value))}
            >
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {divisionResult && (
            <>
              <div className="algebra-box">{divisionResult.algebra}</div>
              <div className="muted" style={{ marginBottom: '0.55rem' }}>
                <strong>Divisor Set ({divisionResult.divisor_books.length} title(s)):</strong>{' '}
                {divisionResult.divisor_books.map((b) => b.title).join(' · ')}
              </div>
              {renderGenericTable(divisionResult.matching_members)}
              <details style={{ marginTop: '0.65rem' }}>
                <summary className="muted" style={{ cursor: 'pointer', fontWeight: 600 }}>
                  View Executed Double NOT EXISTS SQL
                </summary>
                <pre className="sql-box">{divisionResult.rendered_sql}</pre>
              </details>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                Live Query Optimization (<code>EXPLAIN ANALYZE</code>)
              </h3>
              <p className="card-subtitle">
                Compare 4-Table Selection Pushdown vs. Full-Text <code>GIN</code> Index plans.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <select
                value={explainMode}
                onChange={(e) => {
                  const m = e.target.value;
                  setExplainMode(m);
                  refreshExplain(m, explainDept, explainTerm);
                }}
              >
                <option value="pushdown">Selection Pushdown (4-Table Join)</option>
                <option value="fts_gin">Full-Text GIN Index (`tsvector`)</option>
              </select>

              {explainMode === 'pushdown' ? (
                <select
                  value={explainDept}
                  onChange={(e) => {
                    const d = e.target.value;
                    setExplainDept(d);
                    refreshExplain(explainMode, d, explainTerm);
                  }}
                >
                  <option value="AIML">Dept: AIML</option>
                  <option value="CSE">Dept: CSE</option>
                  <option value="ISE">Dept: ISE</option>
                  <option value="ECE">Dept: ECE</option>
                </select>
              ) : (
                <select
                  value={explainTerm}
                  onChange={(e) => {
                    const t = e.target.value;
                    setExplainTerm(t);
                    refreshExplain(explainMode, explainDept, t);
                  }}
                >
                  <option value="Algorithms">Term: Algorithms</option>
                  <option value="Database">Term: Database</option>
                  <option value="Machine">Term: Machine</option>
                </select>
              )}
            </div>
          </div>

          {explainData && (
            <>
              <pre className="sql-box">{explainData.sql}</pre>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                Live PostgreSQL 19 Execution Plan (`EXPLAIN (ANALYZE, COSTS, BUFFERS)`):
              </div>
              <pre className="sql-box" style={{ background: '#1e293b', color: '#a5f3fc' }}>
                {explainData.plan.join('\n')}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
