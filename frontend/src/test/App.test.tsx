import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { api, getWorkspaceKey, sanitizeBusinessPayload } from '../api'
import { inr } from '../format'
import type { Business } from '../types'

const DEMO_BUSINESS: Business = {
  id: 1,
  name: 'Campus Bites',
  description: 'Homemade snacks sold to college students.',
  category: 'Homemade food',
  business_model: 'Product sales',
  target_customers: 'Hostel students & evening study groups',
  location: 'College Campus',
  sales_channel: 'Campus WhatsApp & hostel delivery',
  stage: 'Controlled Pilot',
  working_hours_weekly: 12,
  share_with_incubator: true,
  selling_price: 100,
  monthly_sales: 300,
  monthly_fixed_costs: 5000,
  startup_investment: 5000,
  available_cash: 5000,
  discount_rate: 0,
  refund_rate: 0,
  recoverable_return_rate: 0,
  return_shipping_cost: 0,
  units_per_order: 1,
  costs: [
    { name: 'Ingredients', amount: 35, kind: 'per_unit', category: 'Ingredients', is_cash: true },
    { name: 'Packaging', amount: 8, kind: 'per_unit', category: 'Packaging', is_cash: true },
    { name: 'Delivery', amount: 10, kind: 'per_unit', category: 'Delivery', is_cash: true },
    { name: 'Customer acquisition', amount: 8, kind: 'per_unit', category: 'Marketing', is_cash: true },
    { name: 'Wastage allowance', amount: 5, kind: 'per_unit', category: 'Wastage', is_cash: true },
    { name: 'Founder time', amount: 7, kind: 'per_unit', category: 'Labour', is_cash: false },
    { name: 'Payment fees', amount: 3, kind: 'per_unit', category: 'Payment fees', is_cash: true },
  ],
}

const MOCK_UNIT = {
  gross_revenue_per_unit: 100,
  expected_net_revenue_per_unit: 100,
  direct_cost_per_unit: 50,
  customer_acquisition_cost_per_unit: 8,
  return_related_cost_per_unit: 0,
  cash_variable_cost_per_unit: 69,
  economic_variable_cost_per_unit: 76,
  gross_margin_per_unit: 50,
  gross_margin_pct: 50,
  cash_contribution_per_unit: 31,
  economic_contribution_per_unit: 24,
  cash_contribution_margin_pct: 31,
  contribution_margin_pct: 24,
  monthly_revenue: 30000,
  effective_monthly_fixed_costs: 5000,
  monthly_cash_fixed_costs: 5000,
  monthly_cash_profit: 4300,
  monthly_economic_profit: 2200,
  founder_original_estimated_profit: 65,
  startup_investment: 5000,
  estimated_monthly_roi_pct: 44,
  cost_breakdown: DEMO_BUSINESS.costs.map((c) => ({ ...c, per_unit: c.amount })),
  fixed_and_startup_breakdown: [],
}

const MOCK_BE = {
  achievable: true,
  message: 'Break-even is achievable under the current assumptions.',
  units: 209,
  cash_break_even_units: 162,
  revenue: 20900,
  sales_per_day: 6.97,
  sales_per_week: 48.27,
  recovery_months: 2.27,
  minimum_viable_price: 92.67,
  maximum_sustainable_variable_cost: 83.33,
  margin_of_safety_units: 91,
  margin_of_safety_pct: 30.33,
  chart: [
    { units: 0, revenue: 0, total_cost: 5000 },
    { units: 209, revenue: 20900, total_cost: 20884 },
    { units: 300, revenue: 30000, total_cost: 27800 },
  ],
}

const MOCK_SENS = {
  base_monthly_profit: 2200,
  insight: 'Your business is most sensitive to selling price -10%.',
  risks: [
    {
      assumption: 'Selling price -10%',
      key: 'price',
      monthly_profit: -800,
      profit_change: -3000,
      absolute_impact: 3000,
      contribution_margin_pct: 15.56,
      break_even_units: 358,
      projected_month1_cash: 1300,
      severity: 'critical' as const,
      mitigation: 'Test willingness-to-pay with 5 pre-orders before discounting.',
    },
  ],
  top_three_fragile: [],
  critical_thresholds: {
    minimum_viable_price: 92.67,
    maximum_variable_cost_per_unit: 83.33,
    minimum_monthly_sales_units: 209,
    max_unit_cost_increase_before_loss: 7.33,
  },
  heatmap: [],
}

const TYCOON_ITEM = {
  id: 'posters',
  place: 'media',
  name: '50 posters around campus',
  price: 400,
  recurring_weekly: 0,
  effect: 'Awareness +8',
  note: '',
  kind: 'marketing',
  available: true,
  unavailable_reason: '',
  owned: false,
}

const MOCK_TYCOON_GAME = {
  id: 7,
  archetype: {
    id: 'chai_cart',
    name: 'Chai & Snacks Cart',
    unit: 'cup',
    units: 'cups',
    unit_cost: 18,
    reference_price: 40,
    perishable: true,
    pitch: 'Cheap per sale, high volume.',
  },
  state: {
    archetype: 'chai_cart',
    startup_name: 'Tapri Tales',
    week: 1,
    status: 'active',
    cash: 25000,
    price: 40,
    stock: 0,
    inventory_value: 0,
    quality: 50,
    reputation: 50,
    awareness: 5,
    spot: null,
    equipment: null,
    equipment_value: 0,
    decor: false,
    helpers: 0,
    ambassador: false,
    license: false,
    insurance: false,
    par_level: 0,
    loan: { balance: 0, weekly_payment: 0, weeks_left: 0, principal_weekly: 0 },
    research: { survey: null, footfall: false },
    totals: {},
  },
  week_label: 'Orientation week',
  week_outlook: 'normal',
  upcoming: [{ week: 1, label: 'Orientation week', outlook: 'normal' }],
  total_weeks: 12,
  capacity: 0,
  weekly_bills: 0,
  net_worth: 25000,
  places: [
    { id: 'wholesale', name: 'City Wholesale Market', blurb: 'Stock up.' },
    { id: 'equipment', name: 'Equipment Bazaar', blurb: 'Carts.' },
    { id: 'estates', name: 'Campus Estates Office', blurb: 'Lease a spot.' },
    { id: 'media', name: 'Print & Promo Shop', blurb: 'Posters.' },
    { id: 'jobs', name: 'Student Job Board', blurb: 'Hire.' },
    { id: 'office', name: 'Municipal Office', blurb: 'Licences.' },
    { id: 'bank', name: 'Campus Co-op Bank', blurb: 'Borrow.' },
    { id: 'cafe', name: "Mentor's Café", blurb: 'Research.' },
  ],
  items: [
    TYCOON_ITEM,
    {
      ...TYCOON_ITEM,
      id: 'spot_hostel',
      place: 'estates',
      name: 'Hostel Block C corner',
      price: 600,
      recurring_weekly: 600,
      kind: 'spot',
    },
  ],
  checklist: [{ id: 'spot', label: 'Lease a spot', done: false, place: 'estates' }],
  notebook: ['Start cheap.'],
  milestones: [{ id: 'first_sale', label: 'First sale', description: 'Sell your first unit.', week: null }],
  ledger: [],
  reports: [],
  final_report: null,
  spot_name: null,
  equipment_name: null,
}

async function renderToLanding() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^Menu$/ }))
  fireEvent.click(await screen.findByRole('button', { name: /About VentureVille/i }))
  await screen.findByText(/Simulate Your Success\./i, undefined, { timeout: 8000 })
}

describe('VentureVille core frontend workflows', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const method = init?.method ?? 'GET'
        let payload: unknown = {}

        if (url.endsWith('/tycoon/archetypes')) {
          payload = {
            starting_cash: 25000,
            total_weeks: 12,
            items: [
              {
                id: 'chai_cart',
                name: 'Chai & Snacks Cart',
                unit: 'cup',
                unit_cost: 18,
                reference_price: 40,
                perishable: true,
                license_required: true,
                starter_setup: 6000,
                pitch: 'Cheap per sale, high volume.',
              },
            ],
          }
        } else if (url.endsWith('/tycoon/games')) {
          payload = method === 'POST' ? MOCK_TYCOON_GAME : []
        } else if (url.endsWith('/tycoon/games/7/assess')) {
          payload = {
            item: TYCOON_ITEM,
            verdict: 'wasteful',
            headline: 'Likely a waste',
            blocked: false,
            reasons: [{ level: 'wasteful', text: 'You have nothing to sell yet.' }],
            cash_before: 25000,
            cash_after: 24600,
            weekly_bills_after: 0,
            runway_weeks_after: null,
          }
        } else if (url.endsWith('/ventures')) {
          payload = [{ ...DEMO_BUSINESS, id: 1 }]
        } else if (url.endsWith('/financials/unit-economics')) {
          payload = MOCK_UNIT
        } else if (url.endsWith('/financials/break-even')) {
          payload = MOCK_BE
        } else if (url.endsWith('/financials/sensitivity')) {
          payload = MOCK_SENS
        } else if (url.endsWith('/financials/monte-carlo')) {
          payload = {
            iterations: 5000,
            seed: 1602,
            ranges_used: {},
            probability_of_profit_pct: 59.02,
            probability_of_loss_pct: 40.98,
            probability_of_break_even_pct: 59.02,
            probability_of_cash_shortfall_pct: 12.4,
            expected_profit: 410,
            median_profit: 480,
            std_dev_profit: 1950,
            best_sampled_outcome: 6800,
            worst_sampled_outcome: -5400,
            percentiles: { '5': -2800, '25': -700, '50': 480, '75': 1650, '95': 3400 },
            histogram: [{ lower: -3000, upper: 0, midpoint: -1500, count: 120 }],
            plain_language_summary: 'Simulated 5,000 months.',
            disclaimer: 'Conditional on selected assumptions.',
          }
        } else if (url.endsWith('/financials/cash-flow')) {
          payload = {
            periods: [{ month: 1, label: 'M1', opening: 0, receipts: 30000, payments: 25700, net_cash_flow: 4300, closing: 4300 }],
            horizons: { day_30: 4300, day_90: 12900, month_6: 25800, month_12: 51600 },
            shortage_month: null,
            monthly_net_burn: 0,
            runway_months: null,
            no_projected_net_burn: true,
            minimum_funding_required: 0,
            recommended_working_capital: 25700,
            note: 'Unpaid founder time excluded.',
          }
        } else if (url.includes('/readiness')) {
          payload = {
            checks: {},
            result: {
              score: 68,
              classification: 'Moderately ready',
              breakdown: {
                financial_viability: 25,
                customer_validation: 10,
                cost_preparedness: 15,
                operational_readiness: 8,
                risk_preparedness: 10,
              },
              max_points: {
                financial_viability: 25,
                customer_validation: 25,
                cost_preparedness: 20,
                operational_readiness: 15,
                risk_preparedness: 15,
              },
              strengths: ['Positive economic contribution'],
              weaknesses: ['Customer interviews completed'],
              improvement_actions: [{ action: 'Customer interviews completed', points_gain: 5 }],
              critical_risks: [],
              disclaimer: 'Educational rubric.',
            },
          }
        } else if (url.includes('/roadmap')) {
          payload = {
            timeline_days: 7,
            completed_count: 1,
            total_count: 7,
            first_rupee_unlocked: false,
            principle: 'Validate demand with low-cost paid evidence.',
            tasks: [
              {
                id: 1,
                step_order: 1,
                day: 1,
                title: 'Define one narrow target customer segment',
                estimated_cost: 0,
                category: 'validation',
                priority: 'high',
                depends_on: [],
                completed: true,
                evidence_note: '',
              },
            ],
          }
        } else if (url.includes('/transactions')) {
          payload = {
            items: [],
            actual_revenue: 0,
            net_actual_revenue: 0,
            actual_expenses: 0,
            actual_refunds: 0,
            actual_profit: 0,
            remaining_cash: 5000,
            planned_monthly_revenue: 30000,
            planned_monthly_expenses: 25700,
            planned_monthly_profit: 4300,
            budget_utilization_pct: 0,
            sold_units: 0,
            actual_cac: 0,
            projected_cac: 8,
            first_rupee_achieved: false,
            paid_sales_count: 0,
            expense_by_category: [],
            warnings: [],
          }
        } else if (url.endsWith('/sim/levels')) {
          payload = {
            items: [
              {
                mode: 'cash_crunch',
                level: 1,
                title: 'Level 1 · Survive a 3-Month Cash Crunch',
                badge: 'Cash Flow & Working Capital',
                max_turns: 6,
                difficulty: 'Beginner',
                goal_summary: 'Keep ending cash positive every month.',
              },
            ],
          }
        } else if (url.endsWith('/sim/sessions')) {
          payload = []
        } else if (url.endsWith('/arena/rooms')) {
          payload = {
            items: [
              {
                id: 1,
                code: 'CAMPUS-1',
                name: 'Campus Economy Live Arena',
                category: 'Campus Food & Snacks',
                current_round: 0,
                max_rounds: 8,
                player_count: 4,
              },
            ],
          }
        } else if (url.includes('/arena/rooms/CAMPUS-1')) {
          payload = {
            id: 1,
            code: 'CAMPUS-1',
            name: 'Campus Economy Live Arena',
            category: 'Campus Food & Snacks',
            current_round: 0,
            max_rounds: 8,
            market_state: {
              base_market_demand: 1200,
              reference_price: 100,
              base_unit_cost: 62,
              fixed_cost_per_round: 4200,
              price_war_active: false,
              average_market_price: 100,
              last_commentary: 'Market is open!',
            },
            players: [
              {
                player_id: 'human-1',
                player_name: 'Your Founder Team',
                venture_name: 'Campus Bites',
                is_ai: false,
                cash: 12000,
                cumulative_profit: 0,
                cumulative_revenue: 0,
                quality: 64,
                brand: 60,
                market_share_pct: 25,
                satisfaction_score: 65,
                sustainability_score: 70,
                multi_score: 65,
              },
            ],
            history: [],
            active_shocks: [],
          }
        } else if (url.endsWith('/stakeholder/personas')) {
          payload = {
            items: [
              {
                id: 'customer',
                name: 'Riya · Skeptical Hostel Buyer',
                role: 'Target Customer Interview',
                bio: 'Price-sensitive college student.',
                opening: 'Why would I switch to your offer?',
              },
            ],
          }
        } else if (url.includes('/mentor-history')) {
          payload = []
        }

        return {
          ok: true,
          status: 200,
          json: async () => payload,
          text: async () => JSON.stringify(payload),
        } as Response
      }),
    )
  })

  it('formats INR values and sanitizes recoverable return rate bounds', () => {
    expect(inr(2200)).toContain('2,200')
    expect(inr(null)).toBe('—')

    const sanitized = sanitizeBusinessPayload({
      ...DEMO_BUSINESS,
      refund_rate: 0.05,
      recoverable_return_rate: 0.25,
    })
    expect(sanitized.recoverable_return_rate).toBe(0.05)
    expect('id' in sanitized).toBe(false)
  })

  it('renders competition landing page with live Campus Bites preview slider and enters workspace', async () => {
    await renderToLanding()

    expect(screen.getByText(/Simulate Your Success\./i)).toBeInTheDocument()
    expect(screen.getByText(/22%/)).toBeInTheDocument()
    expect(screen.getByText(/pending independent verification/i)).toBeInTheDocument()

    // Interactive landing slider: changing ingredients from 35 to 50 updates contribution 24 -> 9 and break-even 209 -> 556
    const slider = screen.getByLabelText(/Preview ingredient cost/i)
    fireEvent.change(slider, { target: { value: '50' } })
    expect(screen.getByText('₹9')).toBeInTheDocument()
    expect(screen.getAllByText(/556 units/i).length).toBeGreaterThanOrEqual(2)

    // Enter live demo workspace
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0]).not.toBeDisabled()
    })
    fireEvent.click(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0])

    expect((await screen.findAllByText(/Campus Bites/i)).length).toBeGreaterThan(0)
    expect((await screen.findAllByText(/209 units/i)).length).toBeGreaterThan(0)
    expect((await screen.findAllByText(/₹2,200/)).length).toBeGreaterThan(0)
  })

  it('assigns each browser an isolated guest workspace and sends it on requests', async () => {
    localStorage.setItem('firstrupee_workspace_key', 'demo')
    const key = getWorkspaceKey()
    expect(key).toMatch(/^guest-[a-f0-9]{32}$/)
    expect(getWorkspaceKey()).toBe(key)

    await api('/ventures')
    const lastCall = vi.mocked(fetch).mock.calls.at(-1)
    expect(String(lastCall?.[0])).toBe('/api/ventures')
    const headers = (lastCall?.[1]?.headers ?? {}) as Record<string, string>
    expect(headers['X-Workspace-Key']).toBe(key)
  })

  it('switches between color themes and remembers the choice', async () => {
    await renderToLanding()
    fireEvent.click(screen.getByRole('button', { name: /Change theme/i }))
    fireEvent.click(screen.getByRole('radio', { name: /Ocean/i }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('ocean'))
    expect(localStorage.getItem('firstrupee_theme')).toBe('ocean')

    fireEvent.click(screen.getByRole('button', { name: /Change theme/i }))
    expect(screen.getAllByRole('radio')).toHaveLength(8)
    fireEvent.click(screen.getByRole('radio', { name: /Midnight/i }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('midnight'))
  })

  it('shows a retry screen instead of hanging when the API is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    await renderToLanding()
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0]).not.toBeDisabled()
    })
    fireEvent.click(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0])

    expect(await screen.findByText(/couldn’t load your workspace/i)).toBeInTheDocument()
    expect(screen.getByText(/Cannot reach the VentureVille server/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Retry connection/i })).toBeInTheDocument()
  })

  it('opens the Live Sim Studio, Multiplayer Arena, and Stakeholder Roleplay Lab', async () => {
    await renderToLanding()
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0]).not.toBeDisabled()
    })
    fireEvent.click(screen.getAllByRole('button', { name: /Explore Live Demo/i })[0])
    expect((await screen.findAllByText(/Campus Bites/i)).length).toBeGreaterThan(0)

    // Live Sim Studio
    fireEvent.click(screen.getAllByRole('button', { name: /Live Sim Studio/i })[0])
    expect(await screen.findByText(/Level 1 · Survive a 3-Month Cash Crunch/i)).toBeInTheDocument()

    // Multiplayer Arena
    fireEvent.click(screen.getByRole('button', { name: /Multiplayer Arena/i }))
    expect(await screen.findByText(/Shared-Market Multiplayer Economy/i)).toBeInTheDocument()

    // Stakeholder Roleplay Lab inside AI Mentor
    fireEvent.click(screen.getByRole('button', { name: /AI Mentor & Roleplay/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Stakeholder Roleplay/i }))
    expect(await screen.findByText(/Skeptical Customer/i)).toBeInTheDocument()
  })

  it('opens straight into the game, walks to a building and runs a spend check', async () => {
    render(<App />)
    expect(await screen.findByText(/Pick a business/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Business name/i), { target: { value: 'Tapri Tales' } })
    fireEvent.click(screen.getByRole('button', { name: /Start the semester/i }))

    expect(await screen.findByText('Tapri Tales')).toBeInTheDocument()
    expect(screen.getByText(/Wallet/i)).toBeInTheDocument()

    // First game opens the tutorial; it can be stepped through or skipped, and stays dismissed
    const tour = await screen.findByRole('dialog', { name: /How to play/i })
    expect(tour).toHaveTextContent(/Your job this semester/i)
    fireEvent.click(within(tour).getByRole('button', { name: /^Next$/ }))
    expect(tour).toHaveTextContent(/Moving around/i)
    fireEvent.click(within(tour).getByRole('button', { name: /Skip tutorial/i }))
    expect(screen.queryByRole('dialog', { name: /How to play/i })).not.toBeInTheDocument()
    expect(localStorage.getItem('ventureville-tour-done')).toBe('1')

    // The goal bar explains the current step and why it matters
    const goal = screen.getByRole('region', { name: /Your goal/i })
    expect(goal).toHaveTextContent(/Rent a spot to sell from/i)
    expect(goal).toHaveTextContent(/Busy spots bring more people/i)

    // The checklist walks the character to the building and opens it on arrival
    fireEvent.click(screen.getByRole('button', { name: /Lease a spot/i }))
    const office = await screen.findByRole('dialog', { name: /Campus Estates Office/i }, { timeout: 8000 })
    fireEvent.click(within(office).getAllByRole('button', { name: /^Buy$/ })[0])
    const check = await screen.findByRole('dialog', { name: /Spend check/i })
    expect(check).toHaveTextContent(/You have nothing to sell yet/i)
    expect(screen.getByRole('button', { name: /Walk away/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Buy anyway/i })).toBeInTheDocument()
  }, 15000)

  it('opens the rest of the app from the in-game menu and comes back', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /^Menu$/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dashboard$/ }))
    expect((await screen.findAllByText(/Campus Bites/i)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /Back to game/i }))
    expect(await screen.findByText(/Pick a business/i)).toBeInTheDocument()
  })
})
