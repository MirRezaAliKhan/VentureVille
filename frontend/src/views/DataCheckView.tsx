import { useEffect, useState } from 'react'
import { Database, Download, FileJson } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { API, api } from '../api'
import { CardHeader, MetricCard } from '../components/UiPrimitives'

type CheckStatus = 'calibrated' | 'aligned' | 'stress_test' | 'simplified' | 'context' | 'off'

interface SourceValue {
  indicator: string
  value: number | null
  year: number | null
  source: 'dataset' | 'fallback' | 'missing'
}

interface ModelCheck {
  id: string
  area: string
  title: string
  model_value: string
  data_value: string
  status: CheckStatus
  detail: string
  indicators: string[]
  sources: SourceValue[]
}

interface Indicator {
  id: string
  name: string
  used_for: string
  observations: number
  countries: string[]
  india_latest: { year: number; value: number } | null
}

interface Series {
  id: string
  label: string
  unit: string
  points: Array<{ year: number; india?: number; world?: number; lower_middle_income?: number }>
}

interface DatasetsOverview {
  loaded: boolean
  directory: string
  manifest: {
    retrieved_at?: string
    datasets?: Array<{ name: string; publisher: string; licence: string; homepage: string; tidy_rows: number }>
  }
  indicators: Indicator[]
  series: Series[]
  files: string[]
}

interface ChecksResponse {
  loaded: boolean
  counts: Partial<Record<CheckStatus, number>>
  items: ModelCheck[]
}

const STATUS_LABEL: Record<CheckStatus, string> = {
  calibrated: 'Set from data',
  aligned: 'Matches data',
  stress_test: 'Stress test',
  simplified: 'Simplified',
  context: 'Context',
  off: 'Needs attention',
}

const SERIES_COLORS = { india: 'var(--green)', world: 'var(--purple)', lower_middle_income: 'var(--amber)' }

function formatDate(iso?: string): string {
  if (!iso) return 'unknown date'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function DataCheckView() {
  const [overview, setOverview] = useState<DatasetsOverview | null>(null)
  const [checks, setChecks] = useState<ChecksResponse | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api<DatasetsOverview>('/datasets'), api<ChecksResponse>('/datasets/checks')])
      .then(([o, c]) => {
        if (!active) return
        setOverview(o)
        setChecks(c)
      })
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Could not load the datasets.'))
    return () => {
      active = false
    }
  }, [])

  if (error) {
    return (
      <div className="card" role="alert">
        <CardHeader title="Data check unavailable" subtitle={error} />
      </div>
    )
  }

  if (!overview || !checks) {
    return (
      <div className="card loading-card" role="status">
        <Database />
        <span>Loading datasets…</span>
      </div>
    )
  }

  const source = overview.manifest.datasets?.[0]
  const counts = checks.counts
  const fromData = (counts.calibrated ?? 0) + (counts.aligned ?? 0)

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Data sources</span>
          <h1>Checked against public data</h1>
          <p>
            Loan rates in the game and Live Sim are set from World Bank data for India. Every other assumption is listed
            next to the real number so you can see where VentureVille simplifies.
          </p>
        </div>
        <div className="heading-actions">
          {overview.files.map((name) => (
            <a key={name} className="button secondary" href={`${API}/datasets/files/${name}`} download={name}>
              {name.endsWith('.json') ? <FileJson /> : <Download />} {name}
            </a>
          ))}
        </div>
      </div>

      {!overview.loaded && (
        <div className="card dc-warning" role="alert">
          The dataset files are missing from <code>{overview.directory}</code>, so built-in fallback values are being used.
          Run <code>python backend/scripts/fetch_external_datasets.py</code> to download them.
        </div>
      )}

      <div className="metric-grid">
        <MetricCard label="Assumptions checked" value={String(checks.items.length)} detail="Game, Live Sim and context" />
        <MetricCard label="Set from or match data" value={String(fromData)} tone="green" detail="Calibrated or aligned" />
        <MetricCard
          label="Indicators downloaded"
          value={String(overview.indicators.length)}
          detail={`${source?.tidy_rows ?? 0} yearly values`}
        />
        <MetricCard
          label="Retrieved"
          value={formatDate(overview.manifest.retrieved_at)}
          tone="purple"
          detail={source ? source.licence : 'No manifest'}
        />
      </div>

      <section className="dc-checks" aria-label="Assumption checks">
        {checks.items.map((c) => (
          <article key={c.id} className={`card dc-check dc-${c.status}`}>
            <div className="dc-check-head">
              <small>{c.area}</small>
              <span className={`dc-status dc-status-${c.status}`}>{STATUS_LABEL[c.status]}</span>
            </div>
            <h3>{c.title}</h3>
            <dl className="dc-compare">
              <div>
                <dt>In VentureVille</dt>
                <dd>{c.model_value}</dd>
              </div>
              <div>
                <dt>In the data</dt>
                <dd>{c.data_value}</dd>
              </div>
            </dl>
            <p>{c.detail}</p>
            <ul className="dc-sources">
              {c.sources.map((s) => (
                <li key={s.indicator} title={s.source === 'fallback' ? 'Built-in fallback value' : undefined}>
                  <code>{s.indicator}</code>
                  {s.year ? ` · ${s.year}` : ''}
                  {s.source === 'fallback' ? ' · fallback' : ''}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <div className="dc-charts">
        {overview.series.map((s) => (
          <article key={s.id} className="card dc-chart">
            <CardHeader title={s.label} subtitle={`${s.unit} · ${s.id}`} />
            <div className="dc-chart-body">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={s.points} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 10 }} minTickGap={18} />
                  <YAxis tick={{ fontSize: 10 }} width={44} />
                  <Tooltip
                    formatter={(v) => (typeof v === 'number' ? v.toFixed(2) : String(v))}
                    contentStyle={{ fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {(['india', 'world', 'lower_middle_income'] as const).map((key) =>
                    s.points.some((p) => p[key] !== undefined) ? (
                      <Line
                        key={key}
                        type="monotone"
                        dataKey={key}
                        name={key === 'india' ? 'India' : key === 'world' ? 'World' : 'Lower-middle income'}
                        stroke={SERIES_COLORS[key]}
                        strokeWidth={key === 'india' ? 2.2 : 1.4}
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    ) : null,
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </article>
        ))}
      </div>

      <article className="card">
        <CardHeader
          title="Every indicator in the folder"
          subtitle={source ? `${source.publisher} · ${source.licence} · stored in ${overview.directory}` : overview.directory}
        />
        <div className="dc-table-wrap">
          <table className="dc-table">
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Used for</th>
                <th className="num">India, latest</th>
                <th className="num">Values</th>
              </tr>
            </thead>
            <tbody>
              {overview.indicators.map((i) => (
                <tr key={i.id}>
                  <td>
                    <b>{i.name}</b>
                    <code>{i.id}</code>
                  </td>
                  <td>{i.used_for}</td>
                  <td className="num">
                    {i.india_latest ? `${i.india_latest.value.toLocaleString('en-IN')} (${i.india_latest.year})` : '—'}
                  </td>
                  <td className="num">{i.observations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="dc-footnote">
          The other CSV files in <code>datasets/</code> are synthetic practice data and are labelled as such. There is no open
          dataset of startup survival rates for India, so VentureVille does not claim one.
        </p>
      </article>
    </>
  )
}
