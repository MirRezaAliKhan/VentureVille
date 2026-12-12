import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Download,
  Plus,
  ReceiptIndianRupee,
  ShieldAlert,
  Trash2,
  TrendingUp,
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
import { api, del, downloadCsvReport, post } from '../api'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import { inr } from '../format'
import type { Business, TransactionLedgerResponse } from '../types'

export function TrackerView({
  ventureId,
  business,
  ledger,
  onLedgerUpdate,
}: {
  ventureId: number | null
  business: Business
  ledger: TransactionLedgerResponse | null
  onLedgerUpdate: (next: TransactionLedgerResponse) => void
}) {
  const [txType, setTxType] = useState<'sale' | 'expense' | 'refund' | 'other_income'>('sale')
  const [category, setCategory] = useState('Sales')
  const [description, setDescription] = useState('First campus snack pack order')
  const [amount, setAmount] = useState('100')
  const [quantity, setQuantity] = useState('1')
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid')
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const refreshLedger = useCallback(async () => {
    if (!ventureId) return
    const res = await api<TransactionLedgerResponse>(`/ventures/${ventureId}/transactions`)
    onLedgerUpdate(res)
  }, [ventureId, onLedgerUpdate])

  useEffect(() => {
    refreshLedger().catch(() => {})
  }, [refreshLedger])

  const handleAdd = async () => {
    if (!ventureId || !description.trim() || Number(amount) <= 0) return
    setBusy(true)
    setMessage('')
    try {
      await post('/transactions', {
        venture_id: ventureId,
        transaction_date: txDate,
        description: description.trim(),
        category,
        transaction_type: txType,
        amount: Number(amount),
        quantity: quantity ? Number(quantity) : null,
        payment_status: paymentStatus,
        notes,
      })
      await refreshLedger()
      setMessage(
        txType === 'sale' && paymentStatus === 'paid'
          ? 'First sale recorded. Real paid revenue logged.'
          : 'Transaction saved and variance metrics updated.',
      )
      setNotes('')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record transaction')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: number) => {
    await del(`/transactions/${id}`)
    await refreshLedger()
  }

  const varianceChart = ledger
    ? [
        {
          metric: 'Monthly Revenue',
          Planned: ledger.planned_monthly_revenue,
          Actual: ledger.net_actual_revenue,
        },
        {
          metric: 'Cash Expenses',
          Planned: ledger.planned_monthly_expenses,
          Actual: ledger.actual_expenses,
        },
        {
          metric: 'Cash Surplus',
          Planned: ledger.planned_monthly_profit,
          Actual: ledger.actual_profit,
        },
      ]
    : []

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Expense & Revenue Tracker + Drift Rules</span>
          <h1>Replace projections with bank-verified actuals.</h1>
          <p>
            Tracks sales, expenses, refunds, CAC drift, budget utilization, and early warning
            alerts.
          </p>
        </div>
        <button
          className="button ghost"
          onClick={() => downloadCsvReport('transactions', business, ventureId)}
        >
          <Download /> Export Ledger CSV
        </button>
      </div>

      {ledger?.first_rupee_achieved && (
        <div className="achievement-banner">
          <Award />
          <div>
            <b>First Sale Verified ({ledger.paid_sales_count} paid order{ledger.paid_sales_count > 1 ? 's' : ''})</b>
            <p>You have crossed from pure simulation into validated paid customer traction.</p>
          </div>
        </div>
      )}

      {ledger && ledger.warnings.length > 0 && (
        <div className="warnings-stack">
          {ledger.warnings.map((w) => (
            <div className={`warning-strip ${w.severity}`} key={w.code}>
              <ShieldAlert />
              <div>
                <b>{w.title}</b>
                <p>{w.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {ledger && (
        <div className="metric-grid">
          <MetricCard
            label="Net Actual Revenue"
            value={inr(ledger.net_actual_revenue)}
            detail={`Planned: ${inr(ledger.planned_monthly_revenue)}/mo`}
            tone="green"
          />
          <MetricCard
            label="Actual Expenses"
            value={inr(ledger.actual_expenses)}
            detail={`Budget used: ${ledger.budget_utilization_pct}%`}
          />
          <MetricCard
            label="Realized Net Profit"
            value={inr(ledger.actual_profit)}
            detail={`Refunds: ${inr(ledger.actual_refunds)}`}
            tone={ledger.actual_profit >= 0 ? 'green' : 'red'}
          />
          <MetricCard
            label="Remaining Capital"
            value={inr(ledger.remaining_cash)}
            detail={`Actual CAC: ${inr(ledger.actual_cac)} vs Plan ${inr(ledger.projected_cac)}`}
          />
        </div>
      )}

      <div className="tracker-layout">
        <section className="card form-card">
          <CardHeader title="Record Actual Transaction" />
          <div className="form-grid-2">
            <label>
              Type
              <select
                value={txType}
                onChange={(e) => {
                  const nextType = e.target.value as typeof txType
                  setTxType(nextType)
                  if (nextType === 'sale') setCategory('Sales')
                  else if (nextType === 'refund') setCategory('Refunds')
                  else if (nextType === 'expense') setCategory('Ingredients')
                }}
              >
                <option value="sale">Sale</option>
                <option value="expense">Expense</option>
                <option value="refund">Customer Refund</option>
                <option value="other_income">Other Income</option>
              </select>
            </label>
            <label>
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Sales">Sales</option>
                <option value="Ingredients">Ingredients / Materials</option>
                <option value="Inventory">Inventory Purchase</option>
                <option value="Packaging">Packaging</option>
                <option value="Delivery">Delivery</option>
                <option value="Marketing">Marketing / Ads</option>
                <option value="Equipment">Equipment</option>
                <option value="Refunds">Refunds</option>
                <option value="Operating">Other Operating</option>
              </select>
            </label>
          </div>
          <label>
            Description
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <div className="form-grid-3">
            <label>
              Amount (₹)
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label>
              Qty (units)
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </label>
            <label>
              Payment
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'pending')}
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </label>
          </div>
          <label>
            Date
            <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
          </label>
          <button
            type="button"
            className="button primary full-width"
            onClick={handleAdd}
            disabled={busy || !ventureId}
          >
            <Plus /> {busy ? 'Recording…' : 'Record Transaction'}
          </button>
          {message && <div className="success">{message}</div>}
        </section>

        <div className="tracker-right-col">
          {varianceChart.length > 0 && (
            <section className="card" style={{ marginBottom: 15 }}>
              <CardHeader
                title="Planned Monthly Model vs Recorded Actuals"
                subtitle="Visualizes revenue pacing and expense discipline"
              />
              <div style={{ width: '100%', height: 215 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={varianceChart}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="metric" />
                    <YAxis />
                    <Tooltip formatter={(v) => inr(Number(v))} />
                    <Legend />
                    <Bar dataKey="Planned" fill="#7657d6" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="Actual" fill="#0c8b69" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="card">
            <CardHeader
              title="Transaction Ledger"
              subtitle={`${business.name} · ${ledger?.items.length || 0} entries`}
            />
            {ledger && ledger.items.length > 0 ? (
              <div className="transactions-list">
                {ledger.items.map((item) => (
                  <div className="transaction" key={item.id}>
                    <span className={item.type}>
                      {item.type === 'sale' || item.type === 'other_income' ? (
                        <TrendingUp />
                      ) : (
                        <ReceiptIndianRupee />
                      )}
                    </span>
                    <div>
                      <b>{item.description}</b>
                      <small>
                        {item.date} · {item.category} · {item.status}
                        {item.quantity ? ` · ${item.quantity}u` : ''}
                      </small>
                    </div>
                    <strong
                      className={
                        item.type === 'sale' || item.type === 'other_income'
                          ? 'tx-pos'
                          : 'tx-neg'
                      }
                    >
                      {item.type === 'sale' || item.type === 'other_income' ? '+' : '-'}
                      {inr(item.amount)}
                    </strong>
                    <button
                      type="button"
                      className="icon-button danger"
                      onClick={() => handleDelete(item.id)}
                      aria-label="Delete transaction"
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">
                <ReceiptIndianRupee />
                <h3>No actual transactions recorded yet</h3>
                <p>
                  Log your first customer sale or supplier expense to activate Planned vs Actual
                  variance alerts.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
