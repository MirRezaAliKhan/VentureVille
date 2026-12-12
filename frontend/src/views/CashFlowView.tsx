import { useEffect, useState } from 'react'
import { ShieldAlert, WalletCards } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { post } from '../api'
import { CardHeader, LoadingPanel, MetricCard, SliderField } from '../components/UiPrimitives'
import { inr } from '../format'
import type { Business, CashFlow, UnitEconomics } from '../types'

export function CashFlowView({
  business,
  unit,
  initialCashFlow,
}: {
  business: Business
  unit: UnitEconomics
  initialCashFlow: CashFlow | null
}) {
  const [availableCash, setAvailableCash] = useState(business.available_cash)
  const [startupOutlay, setStartupOutlay] = useState(unit.startup_investment)
  const [paymentDelay, setPaymentDelay] = useState(0)
  const [growthRatePct, setGrowthRatePct] = useState(0)
  const [batchMonth, setBatchMonth] = useState(3)
  const [batchAmount, setBatchAmount] = useState(0)
  const [forecast, setForecast] = useState<CashFlow | null>(initialCashFlow)

  useEffect(() => {
    const monthlyCashExpenses =
      unit.cash_variable_cost_per_unit * business.monthly_sales + unit.monthly_cash_fixed_costs
    const oneTime: Record<number, number> = {}
    if (batchAmount > 0) {
      oneTime[batchMonth] = batchAmount
    }
    post<CashFlow>('/financials/cash-flow', {
      available_cash: availableCash,
      startup_investment: startupOutlay,
      monthly_revenue: unit.monthly_revenue,
      monthly_cash_expenses: monthlyCashExpenses,
      months: 12,
      revenue_growth_rate: growthRatePct / 100,
      payment_delay_months: paymentDelay,
      one_time_payments: oneTime,
    })
      .then(setForecast)
      .catch(() => {})
  }, [
    availableCash,
    startupOutlay,
    paymentDelay,
    growthRatePct,
    batchMonth,
    batchAmount,
    unit.monthly_revenue,
    unit.cash_variable_cost_per_unit,
    unit.monthly_cash_fixed_costs,
    business.monthly_sales,
  ])

  if (!forecast) return <LoadingPanel label="Forecasting 12-month cash balance…" />

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Cash Flow & Business Runway</span>
          <h1>Profitability on paper does not pay tomorrow’s supplier.</h1>
          <p>
            Models 30-day, 90-day, 6-month, and 12-month bank balances while excluding non-cash
            founder time.
          </p>
        </div>
      </div>

      {forecast.shortage_month !== null && (
        <div className="warning-strip">
          <ShieldAlert />
          <div>
            <b>Cash Shortage Warning in Month {forecast.shortage_month}</b>
            <p>
              Projected closing cash drops below ₹0. Minimum additional funding or working-capital
              buffer needed: <b>{inr(forecast.minimum_funding_required)}</b>.
            </p>
          </div>
        </div>
      )}

      <div className="metric-grid">
        <MetricCard
          label="30-Day Closing Cash"
          value={inr(forecast.horizons.day_30)}
          detail={`90-Day (M3): ${inr(forecast.horizons.day_90)}`}
          tone={forecast.horizons.day_30 >= 0 ? 'green' : 'red'}
        />
        <MetricCard
          label="6-Month / 12-Month Cash"
          value={inr(forecast.horizons.month_6)}
          detail={`12-Month: ${inr(forecast.horizons.month_12)}`}
        />
        <MetricCard
          label="Projected Cash Runway"
          value={
            forecast.no_projected_net_burn
              ? 'No net cash burn'
              : `${forecast.runway_months} months`
          }
          detail={`Monthly net burn: ${inr(forecast.monthly_net_burn)}`}
        />
        <MetricCard
          label="Minimum Funding Gap"
          value={inr(forecast.minimum_funding_required)}
          detail={`Working capital buffer: ${inr(forecast.recommended_working_capital)}`}
          tone={forecast.minimum_funding_required > 0 ? 'red' : 'green'}
        />
      </div>

      <div className="simulator-layout">
        <section className="card controls">
          <CardHeader
            title="Cash Timing & Working Capital Controls"
            subtitle="Test payment collection delays & restock outlays"
          />
          <SliderField
            label="Starting Available Cash"
            value={availableCash}
            min={0}
            max={Math.max(50000, business.available_cash * 4)}
            step={500}
            format="inr"
            onChange={setAvailableCash}
          />
          <SliderField
            label="Upfront Startup Outlay"
            value={startupOutlay}
            min={0}
            max={Math.max(40000, unit.startup_investment * 3)}
            step={500}
            format="inr"
            onChange={setStartupOutlay}
          />
          <SliderField
            label="Customer Payment Collection Delay"
            value={paymentDelay}
            min={0}
            max={3}
            suffix=" months"
            onChange={setPaymentDelay}
          />
          <SliderField
            label="Monthly Revenue Growth"
            value={growthRatePct}
            min={-15}
            max={25}
            suffix="%"
            onChange={setGrowthRatePct}
          />
          <SliderField
            label={`One-Time Equipment / Batch Outlay (M${batchMonth})`}
            value={batchAmount}
            min={0}
            max={25000}
            step={500}
            format="inr"
            onChange={setBatchAmount}
          />
          <label className="field" style={{ marginTop: 8 }}>
            <span>Outlay Month</span>
            <select value={batchMonth} onChange={(e) => setBatchMonth(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
          </label>
        </section>

        <div className="cash-charts-col">
          <section className="card">
            <CardHeader
              title="12-Month Projected Closing Cash Balance"
              subtitle="Identifies exact month where working capital turns negative"
            />
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecast.periods}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip formatter={(v) => inr(Number(v))} />
                  <ReferenceLine y={0} stroke="#d95061" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="closing"
                    name="Closing Cash"
                    stroke="#0c8b69"
                    fill="#0c8b6924"
                    strokeWidth={3}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="card" style={{ marginTop: 15 }}>
            <CardHeader
              title="Monthly Cash Receipts vs Cash Payments"
              subtitle={forecast.note}
            />
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecast.periods}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip formatter={(v) => inr(Number(v))} />
                  <Legend />
                  <Bar dataKey="receipts" name="Cash Receipts" fill="#0c8b69" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="payments" name="Cash Payments" fill="#d95061" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      <div className="notice">
        <WalletCards />
        <div>
          <b>Anti-Double-Counting Accounting Rule</b>
          <p>{forecast.note}</p>
        </div>
      </div>
    </>
  )
}
