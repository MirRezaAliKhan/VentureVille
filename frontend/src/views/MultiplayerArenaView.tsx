import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Flame,
  Play,
  PlusCircle,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, post } from '../api'
import { CardHeader, MetricCard, SliderField } from '../components/UiPrimitives'
import { inr } from '../format'
import type { ArenaRoomData, Business } from '../types'

interface RoomSummary {
  id: number
  code: string
  name: string
  category: string
  current_round: number
  max_rounds: number
  player_count: number
}

export function MultiplayerArenaView({ business }: { business: Business }) {
  const [rooms, setRooms] = useState<RoomSummary[]>([])
  const [room, setRoom] = useState<ArenaRoomData | null>(null)
  const [playerId, setPlayerId] = useState<string>('human-1')
  const [joinCode, setJoinCode] = useState('')
  const [newRoomName, setNewRoomName] = useState(`${business.name} Cohort Arena`)
  const [teamName, setTeamName] = useState('Founder Team')

  const [price, setPrice] = useState<number>(business.selling_price)
  const [adSpend, setAdSpend] = useState<number>(1200)
  const [qualitySpend, setQualitySpend] = useState<number>(800)
  const [channel, setChannel] = useState<'direct' | 'pickup_hub' | 'marketplace' | 'campus_ambassador'>('direct')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadRoom = useCallback(async (code: string) => {
    try {
      const [listRes, roomData] = await Promise.all([
        api<{ items: RoomSummary[] }>('/arena/rooms'),
        api<ArenaRoomData>(`/arena/rooms/${code}`),
      ])
      setRooms(listRes.items)
      setRoom(roomData)
      setPrice(roomData.market_state.reference_price)
      const firstHuman = roomData.players.find((p) => !p.is_ai)
      if (firstHuman) setPlayerId(firstHuman.player_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shared-market arena.')
    }
  }, [])

  useEffect(() => {
    let activeFlag = true
    Promise.all([
      api<{ items: RoomSummary[] }>('/arena/rooms'),
      api<ArenaRoomData>('/arena/rooms/CAMPUS-1'),
    ])
      .then(([listRes, roomData]) => {
        if (!activeFlag) return
        setRooms(listRes.items)
        setRoom(roomData)
        setPrice(roomData.market_state.reference_price)
        const firstHuman = roomData.players.find((p) => !p.is_ai)
        if (firstHuman) setPlayerId(firstHuman.player_id)
      })
      .catch((err) => {
        if (activeFlag) {
          setError(err instanceof Error ? err.message : 'Failed to load shared-market arena.')
        }
      })
    return () => {
      activeFlag = false
    }
  }, [])

  const handleCreateRoom = async () => {
    if (!newRoomName.trim()) return
    setBusy(true)
    setError('')
    try {
      const created = await post<ArenaRoomData>('/arena/rooms', {
        name: newRoomName.trim(),
        category: business.category || 'Campus Food & Snacks',
        player_name: teamName.trim() || 'Founder Team',
        venture_name: business.name,
        base_price: business.selling_price,
        base_unit_cost: Math.max(10, Math.round(business.selling_price * 0.6)),
        max_rounds: 8,
      })
      setRoom(created)
      setPlayerId('human-1')
      setPrice(created.market_state.reference_price)
      const listRes = await api<{ items: RoomSummary[] }>('/arena/rooms')
      setRooms(listRes.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create arena room.')
    } finally {
      setBusy(false)
    }
  }

  const handleJoinRoom = async () => {
    const code = joinCode.trim().toUpperCase()
    if (!code) return
    setBusy(true)
    setError('')
    try {
      const joined = await post<ArenaRoomData>(`/arena/rooms/${code}/join`, {
        player_name: teamName.trim() || 'Challenger Team',
        venture_name: business.name,
      })
      setRoom(joined)
      if (joined.joined_player_id) setPlayerId(joined.joined_player_id)
      setJoinCode('')
      const listRes = await api<{ items: RoomSummary[] }>('/arena/rooms')
      setRooms(listRes.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.')
    } finally {
      setBusy(false)
    }
  }

  const handlePlayRound = async () => {
    if (!room || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await post<ArenaRoomData>(`/arena/rooms/${room.code}/move`, {
        player_id: playerId,
        price,
        ad_spend: adSpend,
        quality_spend: qualitySpend,
        channel,
      })
      setRoom(updated)
      const listRes = await api<{ items: RoomSummary[] }>('/arena/rooms')
      setRooms(listRes.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear round.')
    } finally {
      setBusy(false)
    }
  }

  const myPlayer = room?.players.find((p) => p.player_id === playerId) ?? room?.players[0]
  const latestRound = room?.history?.[room.history.length - 1] ?? null

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Shared-Market Multiplayer Economy</span>
          <h1>Compete head-to-head in a live campus economy.</h1>
          <p>
            Every team operates in the same demand pool—if one founder starts a price war or floods
            ads, industry margins shift and everyone must adapt.
          </p>
        </div>
        {room && (
          <div className="arena-code-badge">
            <span>Room Code</span>
            <strong>{room.code}</strong>
            <small>
              Round {room.current_round} / {room.max_rounds}
            </small>
          </div>
        )}
      </div>

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      {/* Active Instructor Shocks Banner */}
      {room && room.active_shocks.length > 0 && (
        <div className="warning-strip" style={{ marginBottom: 14 }}>
          <Zap />
          <div>
            <b>Live Incubator Market Shock Active: {room.active_shocks.map((s) => s.title).join(' · ')}</b>
            <p>
              {room.active_shocks[0].description ||
                `Demand ×${room.active_shocks[0].demand_multiplier} · Unit Cost ×${room.active_shocks[0].cost_multiplier}`}
            </p>
          </div>
        </div>
      )}

      {/* Price War Alert */}
      {room?.market_state.price_war_active && (
        <div className="warning-strip" style={{ marginBottom: 14 }}>
          <Flame />
          <div>
            <b>Price War Detected in Shared Market!</b>
            <p>
              Average market price fell to {inr(room.market_state.average_market_price)} (baseline{' '}
              {inr(room.market_state.reference_price)}). Differentiate on quality, brand, or
              low-fee channels to protect unit margins.
            </p>
          </div>
        </div>
      )}

      {/* Room Management Bar */}
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="arena-lobby-grid">
          <div>
            <small className="eyebrow">Switch Active Room</small>
            <div className="scenario-pills" style={{ marginTop: 6 }}>
              {rooms.slice(0, 5).map((r) => (
                <button
                  key={r.code}
                  type="button"
                  className={room?.code === r.code ? 'active' : ''}
                  onClick={() => void loadRoom(r.code)}
                >
                  {r.code} · {r.name} ({r.player_count} teams)
                </button>
              ))}
            </div>
          </div>

          <div className="arena-join-create">
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Your team name…"
              aria-label="Your team name"
            />
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Room code (e.g. EC-A1B2)"
              aria-label="Join room code"
            />
            <button
              type="button"
              className="button secondary small"
              onClick={() => void handleJoinRoom()}
              disabled={busy || !joinCode.trim()}
            >
              <Users /> Join
            </button>
            <input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="New arena name…"
              aria-label="New room name"
            />
            <button
              type="button"
              className="button primary small"
              onClick={() => void handleCreateRoom()}
              disabled={busy}
            >
              <PlusCircle /> New Room
            </button>
          </div>
        </div>
      </section>

      {room && myPlayer && (
        <>
          <div className="metric-grid">
            <MetricCard
              label="Your Cash Reserve"
              value={inr(myPlayer.cash)}
              detail={`Cumulative profit: ${inr(myPlayer.cumulative_profit)}`}
              tone={myPlayer.cash >= 10000 ? 'green' : 'red'}
            />
            <MetricCard
              label="Your Market Share"
              value={`${myPlayer.market_share_pct}%`}
              detail={`Avg market price: ${inr(room.market_state.average_market_price)}`}
              tone="purple"
            />
            <MetricCard
              label="Multi-Dimensional Score"
              value={`${myPlayer.multi_score} / 100`}
              detail={`Sat ${myPlayer.satisfaction_score} · Sust ${myPlayer.sustainability_score}`}
              tone="green"
            />
            <MetricCard
              label="Shared Market Pool"
              value={`${latestRound?.total_market_units ?? room.market_state.base_market_demand} units`}
              detail={`${room.players.length} competing ventures`}
            />
          </div>

          <div className="sim-studio-grid">
            {/* Round Move Submission */}
            <section className="card">
              <CardHeader
                title={`Submit Round ${room.current_round + 1} Strategy`}
                subtitle={`Playing as ${myPlayer.venture_name} (${myPlayer.player_name})`}
              />
              <SliderField
                label="Selling Price"
                value={price}
                min={Math.max(20, Math.round(room.market_state.base_unit_cost * 0.9))}
                max={Math.round(room.market_state.reference_price * 1.8)}
                format="inr"
                onChange={setPrice}
              />
              <SliderField
                label="Ad Spend (Share of Voice)"
                value={adSpend}
                min={0}
                max={5000}
                step={200}
                format="inr"
                onChange={setAdSpend}
              />
              <SliderField
                label="Product Quality & Service Spend"
                value={qualitySpend}
                min={0}
                max={4000}
                step={200}
                format="inr"
                onChange={setQualitySpend}
              />
              <label className="field">
                <span>Distribution Channel Strategy</span>
                <select
                  value={channel}
                  onChange={(e) =>
                    setChannel(
                      e.target.value as 'direct' | 'pickup_hub' | 'marketplace' | 'campus_ambassador',
                    )
                  }
                >
                  <option value="direct">Direct WhatsApp & DMs (2.5% fee · balanced)</option>
                  <option value="pickup_hub">Campus Pickup Hub (1% fee · highest margin)</option>
                  <option value="marketplace">Aggregator Marketplace (14% fee · +24% reach)</option>
                  <option value="campus_ambassador">Student Ambassadors (6% fee · +15% reach & trust)</option>
                </select>
              </label>

              <button
                type="button"
                className="button primary full-width"
                onClick={() => void handlePlayRound()}
                disabled={busy || room.current_round >= room.max_rounds}
              >
                <Play />{' '}
                {room.current_round >= room.max_rounds
                  ? 'Arena Season Complete — Start a New Room'
                  : busy
                    ? 'Clearing Shared Market…'
                    : `Clear Round ${room.current_round + 1} Against Rivals`}
              </button>

              <div className="postmortem-summary" style={{ marginTop: 14 }}>
                <Swords size={15} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                {room.market_state.last_commentary}
              </div>
            </section>

            {/* Shared Market Chart */}
            <section className="card">
              <CardHeader
                title="Live Competitor Performance & Market Share"
                subtitle="Compares multi-dimensional score & market share across all teams"
              />
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={room.players}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="venture_name" tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="multi_score" name="Multi-Dim Score" fill="#0c8b69" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="market_share_pct" name="Market Share %" fill="#7657d6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Multi-Dimensional Leaderboard */}
          <section className="card" style={{ marginTop: 16 }}>
            <CardHeader
              title="Multi-Dimensional Cohort Leaderboard"
              subtitle="Graded across profitability, customer satisfaction, and margin sustainability"
              action={
                <span className="tag-pill gold">
                  <Trophy size={13} /> Balanced Scoring
                </span>
              }
            />
            <div className="heatmap-wrap">
              <table className="cohort-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Venture / Team</th>
                    <th>Share %</th>
                    <th>Cash Reserve</th>
                    <th>Cum. Profit</th>
                    <th>Satisfaction</th>
                    <th>Sustainability</th>
                    <th>Composite Score</th>
                  </tr>
                </thead>
                <tbody>
                  {room.players.map((p, idx) => (
                    <tr key={p.player_id} className={p.player_id === playerId ? 'highlight-row' : ''}>
                      <td>
                        <b>#{idx + 1}</b>
                      </td>
                      <td>
                        <b>{p.venture_name}</b>{' '}
                        {p.player_id === playerId && <span className="tag-pill gold">You</span>}
                        {p.is_ai && <span className="tag-pill">AI Rival</span>}
                        <br />
                        <small>{p.player_name}</small>
                      </td>
                      <td>{p.market_share_pct}%</td>
                      <td>{inr(p.cash)}</td>
                      <td className={p.cumulative_profit >= 0 ? 'pos-text' : 'neg-text'}>
                        {inr(p.cumulative_profit)}
                      </td>
                      <td>{p.satisfaction_score}/100</td>
                      <td>{p.sustainability_score}/100</td>
                      <td>
                        <b>{p.multi_score}/100</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {latestRound && (
            <section className="card" style={{ marginTop: 16 }}>
              <CardHeader
                title={`Round ${latestRound.round} Causal Breakdown`}
                subtitle="Exact pricing, channel fees, unit sales, and profit by team"
              />
              <div className="heatmap-wrap">
                <table className="cohort-table">
                  <thead>
                    <tr>
                      <th>Venture</th>
                      <th>Price</th>
                      <th>Channel</th>
                      <th>Units Sold</th>
                      <th>Revenue</th>
                      <th>Round Profit</th>
                      <th>Unit Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latestRound.results.map((r) => (
                      <tr key={r.player_id}>
                        <td>
                          <b>{r.venture_name}</b>
                        </td>
                        <td>{inr(r.price)}</td>
                        <td>{r.channel}</td>
                        <td>{r.units_sold}</td>
                        <td>{inr(r.revenue)}</td>
                        <td className={r.profit >= 0 ? 'pos-text' : 'neg-text'}>{inr(r.profit)}</td>
                        <td>
                          {r.contribution_margin_pct < 15 && <AlertTriangle size={13} />} {r.contribution_margin_pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  )
}
