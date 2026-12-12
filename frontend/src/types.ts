export type CostKind = 'per_unit' | 'per_order' | 'percentage' | 'monthly' | 'startup'
export type UserRole = 'founder' | 'incubator'
export type SandboxObjective =
  | 'balanced'
  | 'max_profit'
  | 'min_risk'
  | 'min_capital'
  | 'fastest_recovery'
  | 'lowest_breakeven'

export type NavTab =
  | 'overview'
  | 'launchpad'
  | 'economics'
  | 'tycoon'
  | 'sim_studio'
  | 'simulator'
  | 'risk'
  | 'cash'
  | 'readiness'
  | 'roadmap'
  | 'tracker'
  | 'mentor'
  | 'arena'
  | 'reports'
  | 'incubator'
  | 'data'
  | 'settings'

export interface UserProfile {
  id: number
  email: string
  full_name: string
  role: UserRole
  institution: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: UserProfile
}

export interface CostItem {
  name: string
  amount: number
  kind: CostKind
  category: string
  is_cash: boolean
}

export interface Business {
  id?: number
  name: string
  description: string
  category: string
  business_model?: string
  target_customers?: string
  location?: string
  sales_channel?: string
  stage?: string
  working_hours_weekly?: number
  share_with_incubator?: boolean
  selling_price: number
  monthly_sales: number
  monthly_fixed_costs: number
  startup_investment: number
  available_cash: number
  discount_rate: number
  refund_rate: number
  recoverable_return_rate: number
  return_shipping_cost?: number
  units_per_order?: number
  costs: CostItem[]
}

export interface UnitEconomics {
  gross_revenue_per_unit: number
  expected_net_revenue_per_unit: number
  direct_cost_per_unit: number
  customer_acquisition_cost_per_unit: number
  return_related_cost_per_unit: number
  cash_variable_cost_per_unit: number
  economic_variable_cost_per_unit: number
  gross_margin_per_unit: number
  gross_margin_pct: number
  cash_contribution_per_unit: number
  economic_contribution_per_unit: number
  cash_contribution_margin_pct: number
  contribution_margin_pct: number
  monthly_revenue: number
  effective_monthly_fixed_costs: number
  monthly_cash_fixed_costs: number
  monthly_cash_profit: number
  monthly_economic_profit: number
  founder_original_estimated_profit: number
  startup_investment: number
  estimated_monthly_roi_pct: number | null
  cost_breakdown: Array<CostItem & { per_unit: number }>
  fixed_and_startup_breakdown: CostItem[]
}

export interface BreakEven {
  achievable: boolean
  message: string
  units: number | null
  cash_break_even_units: number | null
  revenue: number | null
  sales_per_day: number | null
  sales_per_week: number | null
  recovery_months: number | null
  minimum_viable_price: number
  maximum_sustainable_variable_cost: number
  margin_of_safety_units: number | null
  margin_of_safety_pct: number | null
  chart?: Array<{ units: number; revenue: number; total_cost: number }>
}

export interface RiskItem {
  assumption: string
  key: string
  monthly_profit: number
  profit_change: number
  absolute_impact: number
  contribution_margin_pct: number
  break_even_units: number | null
  projected_month1_cash: number
  severity: 'critical' | 'high' | 'moderate'
  mitigation: string
}

export interface Sensitivity {
  base_monthly_profit: number
  risks: RiskItem[]
  top_three_fragile: RiskItem[]
  critical_thresholds: {
    minimum_viable_price: number
    maximum_variable_cost_per_unit: number
    minimum_monthly_sales_units: number | null
    max_unit_cost_increase_before_loss: number
  }
  heatmap: Array<{
    price_delta_pct: number
    cells: Array<{ demand_delta_pct: number; monthly_profit: number }>
  }>
  insight: string
}

export interface VariableRange {
  minimum: number
  likely: number
  maximum: number
}

export interface MonteCarlo {
  iterations: number
  seed: number
  ranges_used: Record<string, VariableRange>
  probability_of_profit_pct: number
  probability_of_loss_pct: number
  probability_of_break_even_pct: number
  probability_of_cash_shortfall_pct: number
  expected_profit: number
  median_profit: number
  std_dev_profit: number
  best_sampled_outcome: number
  worst_sampled_outcome: number
  percentiles: Record<string, number>
  histogram: Array<{ lower: number; upper: number; midpoint: number; count: number }>
  plain_language_summary: string
  disclaimer: string
}

export interface CashFlow {
  periods: Array<{
    month: number
    label: string
    opening: number
    receipts: number
    payments: number
    net_cash_flow: number
    closing: number
  }>
  horizons: {
    day_30: number
    day_90: number
    month_6: number
    month_12: number
  }
  shortage_month: number | null
  monthly_net_burn: number
  runway_months: number | null
  no_projected_net_burn: boolean
  minimum_funding_required: number
  recommended_working_capital: number
  note: string
}

export interface ReadinessChecks {
  target_audience_identified: boolean
  customer_interviews_completed: boolean
  demand_tested: boolean
  purchase_commitments: boolean
  paying_customer: boolean
  hidden_costs_reviewed: boolean
  supplier_quotes_collected: boolean
  recurring_expenses_calculated: boolean
  mvp_prepared: boolean
  sales_channel_identified: boolean
  fulfilment_defined: boolean
  compliance_checked: boolean
  sensitivity_completed: boolean
  contingency_budget: boolean
  runway_reviewed: boolean
  mitigation_actions_identified: boolean
}

export interface Readiness {
  score: number
  classification: string
  breakdown: Record<string, number>
  max_points: Record<string, number>
  strengths: string[]
  weaknesses: string[]
  improvement_actions: Array<{ action: string; points_gain: number }>
  critical_risks: string[]
  disclaimer: string
}

export interface RoadmapTask {
  id: number
  step_order?: number
  day: number
  title: string
  estimated_cost: number
  category: string
  priority: string
  depends_on: number[]
  completed: boolean
  evidence_note: string
}

export interface Roadmap {
  timeline_days: number
  completed_count?: number
  total_count?: number
  first_rupee_unlocked?: boolean
  tasks: RoadmapTask[]
  principle: string
}

export interface TemplateItem {
  slug: string
  name: string
  category: string
  business_model?: string
  description: string
  selling_price: number
  monthly_sales: number
  monthly_fixed_costs: number
  startup_investment?: number
  available_cash?: number
  sales_channel?: string
  costs: Array<Partial<CostItem> & { name: string; amount: number; category: string }>
  hidden_costs?: string[]
  risks: string[]
  first_sale: string
}

export interface SuggestedCostItem extends CostItem {
  group: string
  why: string
}

export interface IdeaAnalysisResponse {
  extracted: {
    suggested_name: string
    category: string
    business_model: string
    target_customers: string
    location: string
    initial_budget: number
    selling_price: number
    expected_monthly_sales: number
    sales_channel: string
    working_hours_weekly: number
  }
  suggestions: {
    category: string
    revenue_model: string
    target_customers: string
    required_resources: string[]
    cost_categories: string[]
    suggested_cost_items: SuggestedCostItem[]
    risks: string[]
    sales_channels: string[]
    validation_assumptions: string[]
  }
  draft_business: Business
  preview_unit_economics: UnitEconomics
  preview_break_even: BreakEven
  budget_detected: number
  confidence: string
  notice: string
}

export interface SandboxScenarioResult {
  name: string
  summary: string
  selling_price: number
  monthly_sales: number
  startup_investment: number
  contribution_per_unit: number
  contribution_margin_pct: number
  monthly_economic_profit: number
  monthly_cash_profit: number
  break_even_units: number | null
  recovery_months: number | null
  probability_of_profit_pct: number
  runway_months: number | null
  no_projected_net_burn: boolean
  minimum_funding_required: number
  business: Business
}

export interface SandboxComparisonResponse {
  objective: SandboxObjective
  recommended: string
  explanation: string
  scenarios: SandboxScenarioResult[]
  ranked_names: string[]
  notice: string
}

export interface SavedScenarioItem {
  id: number
  name: string
  scenario_type: string
  metrics: {
    selling_price: number
    monthly_sales: number
    contribution_per_unit: number
    monthly_economic_profit: number
    break_even_units: number | null
  }
  business: Business
  created_at: string
}

export interface TransactionRow {
  id: number
  date: string
  description: string
  category: string
  type: 'sale' | 'expense' | 'refund' | 'other_income'
  amount: number
  quantity?: number | null
  status: 'paid' | 'pending'
  notes?: string
}

export interface LedgerWarning {
  code: string
  severity: 'critical' | 'high' | 'moderate'
  title: string
  detail: string
}

export interface TransactionLedgerResponse {
  items: TransactionRow[]
  actual_revenue: number
  net_actual_revenue: number
  actual_expenses: number
  actual_refunds: number
  actual_profit: number
  remaining_cash: number
  planned_monthly_revenue: number
  planned_monthly_expenses: number
  planned_monthly_profit: number
  budget_utilization_pct: number
  sold_units: number
  actual_cac: number
  projected_cac: number
  first_rupee_achieved: boolean
  paid_sales_count: number
  expense_by_category: Array<{ category: string; amount: number }>
  warnings: LedgerWarning[]
}

export interface IncubatorCohortResponse {
  viewer_role: string
  live_access: boolean
  consented_live_count: number
  demo_cohort_included: boolean
  summary: {
    total_ventures: number
    average_readiness_score: number
    ventures_needing_assistance: number
    first_sale_milestones_achieved: number
  }
  categories: Array<{ category: string; count: number }>
  ventures: Array<{
    id: string
    name: string
    founder: string
    category: string
    stage: string
    readiness_score: number
    contribution_per_unit: number
    monthly_profit: number
    first_sale_achieved: boolean
    risk_level: 'critical' | 'high' | 'moderate' | 'low'
    top_challenge: string
    is_demo_cohort: boolean
  }>
  privacy_notice: string
}

export type SimMode = 'sandbox' | 'cash_crunch' | 'pmf_quest' | 'price_war' | 'scale_equity'
export type FundingAction = 'none' | 'micro_loan' | 'angel_round' | 'vc_seed'
export type ResearchAction = 'none' | 'customer_interviews' | 'ab_price_test' | 'competitor_audit'
export type PivotAction = 'none' | 'subscription' | 'premium_bundle' | 'b2b_bulk'
export type StakeholderPersona = 'customer' | 'investor' | 'supplier'

export interface SimLevel {
  mode: SimMode
  level: number
  title: string
  badge: string
  max_turns: number
  difficulty: string
  goal_summary: string
}

export interface SimDilemmaChoice {
  id: string
  label: string
  tradeoff: string
}

export interface SimDilemma {
  id: string
  title: string
  category: string
  prompt: string
  choices: SimDilemmaChoice[]
}

export interface CausalFactor {
  severity: 'critical' | 'high' | 'moderate' | 'positive' | 'info'
  cause: string
  effect: string
}

export interface MicroLesson {
  id: string
  title: string
  concept: string
  formula: string
  explanation: string
  actionable_tip: string
}

export interface SimTurnRecord {
  turn: number
  label: string
  season: string
  season_multiplier: number
  resolved_dilemma: string | null
  units_sold: number
  total_demand: number
  unfulfilled_demand: number
  effective_price: number
  effective_unit_cost: number
  revenue: number
  gross_profit: number
  net_profit: number
  opening_cash: number
  net_cash_flow: number
  ending_cash: number
  runway_months: number | null
  contribution_per_unit: number
  contribution_margin_pct: number
  active_customers: number
  new_customers: number
  churned_customers: number
  churn_rate_pct: number
  cac: number
  ltv: number
  ltv_cac_ratio: number
  capacity_utilization_pct: number
  product_quality: number
  brand_trust: number
  morale: number
  burnout: number
  equity_retained_pct: number
  debt_balance: number
  competitor_price: number
  causal_factors: CausalFactor[]
  post_mortem_summary: string
  triggered_lessons: MicroLesson[]
}

export interface SimScorecard {
  overall: number
  archetype: string
  axes: Array<{ axis: string; key: string; score: number }>
  goal_status: 'in_progress' | 'achieved' | 'completed' | 'failed'
  goal_note: string
}

export interface SimSessionSummary {
  id: number
  title: string
  mode: SimMode
  branch_name: string
  parent_session_id: number | null
  branch_from_turn: number | null
  current_turn: number
  max_turns: number
  status: string
  scorecard: SimScorecard
  created_at: string | null
}

export interface SimSessionData {
  id: number
  title: string
  mode: SimMode
  branch_name: string
  parent_session_id: number | null
  branch_from_turn: number | null
  status: 'active' | 'completed' | 'bankrupt'
  current_turn: number
  max_turns: number
  state: {
    mode: SimMode
    level_title: string
    goal_summary: string
    venture_name: string
    cash: number
    starting_cash: number
    receivables_pending: number
    cumulative_revenue: number
    cumulative_profit: number
    selling_price: number
    unit_variable_cost: number
    base_fixed_costs: number
    active_customers: number
    monthly_churn_rate: number
    ltv: number
    cac: number
    ltv_cac_ratio: number
    team_helpers: number
    helper_monthly_salary: number
    base_capacity: number
    capacity_per_helper: number
    product_quality: number
    brand_trust: number
    organic_equity: number
    morale: number
    burnout: number
    equity_retained_pct: number
    debt_balance: number
    monthly_emi: number
    investor_pressure: number
    active_pivot: PivotAction
    competitor_price: number
    active_dilemma: SimDilemma | null
    valuation_estimate: number
    last_post_mortem: {
      turn: number
      summary: string
      causal_factors: CausalFactor[]
      triggered_lessons: MicroLesson[]
    } | null
  }
  market_intel: {
    next_month_season: string
    seasonality_multiplier: number
    competitor_price: number
    willingness_to_pay_hint: string
    customer_insight: string
    competitor_intel: string
    research_unlocked: {
      customer_interviews: boolean
      ab_price_test: boolean
      competitor_audit: boolean
    }
  }
  history: SimTurnRecord[]
  scorecard: SimScorecard
  micro_lessons: MicroLesson[]
  latest_turn?: SimTurnRecord
}

export interface StakeholderPersonaInfo {
  id: StakeholderPersona
  name: string
  role: string
  bio: string
  opening: string
}

export interface StakeholderEvaluation {
  persona: StakeholderPersona
  persona_name: string
  turn_number: number
  scores: {
    clarity: number
    evidence_use: number
    negotiation_leverage: number
    overall: number
  }
  coaching_tip: string
  deal_outcome_hint: string
}

export interface StakeholderReplyResponse {
  provider: string
  persona: StakeholderPersona
  reply: string
  evaluation: StakeholderEvaluation
  evidence: Record<string, number | string | null>
}

export interface CohortShockItem {
  id: number
  title: string
  shock_type: 'inflation' | 'demand_dip' | 'fest_surge' | 'fee_hike' | 'competitor_entry' | 'custom'
  description: string
  demand_multiplier: number
  cost_multiplier: number
  price_pressure: number
  active: boolean
  created_by: string
  created_at: string | null
}

export interface ArenaPlayer {
  player_id: string
  player_name: string
  venture_name: string
  is_ai: boolean
  cash: number
  cumulative_profit: number
  cumulative_revenue: number
  quality: number
  brand: number
  market_share_pct: number
  satisfaction_score: number
  sustainability_score: number
  multi_score: number
}

export interface ArenaRoundResult {
  player_id: string
  player_name: string
  venture_name: string
  is_ai: boolean
  price: number
  ad_spend: number
  quality_spend: number
  channel: string
  units_sold: number
  market_share_pct: number
  revenue: number
  profit: number
  ending_cash: number
  contribution_margin_pct: number
  multi_score: number
}

export interface ArenaRoundEntry {
  round: number
  total_market_units: number
  average_market_price: number
  price_war_active: boolean
  active_shocks: string[]
  commentary: string
  results: ArenaRoundResult[]
}

export interface ArenaRoomData {
  id: number
  code: string
  name: string
  category: string
  current_round: number
  max_rounds: number
  market_state: {
    base_market_demand: number
    reference_price: number
    base_unit_cost: number
    fixed_cost_per_round: number
    price_war_active: boolean
    average_market_price: number
    last_commentary: string
  }
  players: ArenaPlayer[]
  history: ArenaRoundEntry[]
  active_shocks: CohortShockItem[]
  joined_player_id?: string
  latest_round?: ArenaRoundEntry
}

export interface DecisionLogItem {
  session_id: number
  title: string
  mode: string
  branch_name: string
  turns_completed: number
  max_turns: number
  status: string
  overall_score: number
  archetype: string
  ending_cash: number
  equity_retained_pct: number
  ltv_cac_ratio: number
  dilemmas_resolved: Array<{ turn: number; dilemma: string; choice: string }>
  latest_summary: string
}

// ---------------------------------------------------------------------------
// Founder Tycoon
// ---------------------------------------------------------------------------

export type TycoonArchetypeId = 'chai_cart' | 'merch_studio' | 'phone_kiosk'
export type TycoonVerdict = 'sound' | 'caution' | 'wasteful'
export type TycoonTone = 'good' | 'bad' | 'neutral'
export type TycoonPlaceId =
  | 'wholesale'
  | 'equipment'
  | 'estates'
  | 'media'
  | 'jobs'
  | 'office'
  | 'bank'
  | 'cafe'

export interface TycoonArchetypeCard {
  id: TycoonArchetypeId
  name: string
  unit: string
  unit_cost: number
  reference_price: number
  perishable: boolean
  license_required: boolean
  starter_setup: number
  pitch: string
}

export interface TycoonGameSummary {
  id: number
  startup_name: string
  archetype: TycoonArchetypeId
  status: 'active' | 'finished' | 'bankrupt'
  week: number
  net_worth: number
  updated_at: string | null
}

export interface TycoonItem {
  id: string
  place: TycoonPlaceId
  name: string
  price: number
  recurring_weekly: number
  effect: string
  note: string
  kind: string
  available: boolean
  unavailable_reason: string
  owned: boolean
}

export interface TycoonAssessment {
  item: TycoonItem
  verdict: TycoonVerdict
  headline: string
  blocked: boolean
  reasons: Array<{ level: TycoonVerdict; text: string }>
  cash_before: number
  cash_after: number
  weekly_bills_after: number
  runway_weeks_after: number | null
}

export interface TycoonLedgerEntry {
  id: number
  week: number
  place: string
  label: string
  amount: number
  verdict: TycoonVerdict | null
  kind: string
  balance_after: number
}

export interface TycoonDay {
  day: string
  customers: number
  sold: number
  missed: number
  revenue: number
  spoiled: number
  closed: boolean
}

export interface TycoonWeekReport {
  week: number
  calendar: string
  price: number
  days: TycoonDay[]
  units_sold: number
  missed_stock: number
  missed_capacity: number
  spoiled: number
  restocked: number
  revenue: number
  cogs: number
  spoilage_cost: number
  storm_loss: number
  rent: number
  wages: number
  ambassador: number
  interest: number
  loan_payment: number
  fine: number
  repair: number
  one_off_expenses: number
  operating_profit: number
  cash_end: number
  net_worth_end: number
  events: Array<{ tone: TycoonTone; text: string }>
  notes: Array<{ tone: TycoonTone; text: string }>
  decision?: TycoonDecision
}

export interface TycoonSurvey {
  spot: string
  week: number
  points: Array<{ price: number; buyers_per_day: number }>
  best_price: number
  best_daily_margin: number
}

export interface TycoonState {
  archetype: TycoonArchetypeId
  startup_name: string
  week: number
  status: 'active' | 'finished' | 'bankrupt'
  cash: number
  price: number
  stock: number
  inventory_value: number
  quality: number
  reputation: number
  awareness: number
  spot: string | null
  equipment: string | null
  equipment_value: number
  decor: boolean
  helpers: number
  ambassador: boolean
  license: boolean
  insurance: boolean
  par_level: number
  loan: { balance: number; weekly_payment: number; weeks_left: number; principal_weekly: number }
  research: { survey: TycoonSurvey | null; footfall: boolean }
  totals: Record<string, number>
}

export interface TycoonFinalReport {
  status: 'finished' | 'bankrupt'
  weeks_played: number
  net_worth: number
  roi_pct: number
  revenue: number
  operating_profit: number
  units_sold: number
  avoidable_losses: Record<string, number>
  avoidable_total: number
  missed_revenue: number
  interest_paid: number
  risky_buys: number
  wasteful_buys: number
  smart_skips: number
  loss_avoidance_score: number
  grade: 'A' | 'B' | 'C' | 'D' | 'F'
  best_week: { week: number; profit: number } | null
  worst_week: { week: number; profit: number } | null
}

export interface TycoonGame {
  id: number
  archetype: {
    id: TycoonArchetypeId
    name: string
    unit: string
    units: string
    unit_cost: number
    reference_price: number
    perishable: boolean
    pitch: string
  }
  state: TycoonState
  week_label: string
  week_outlook: 'busy' | 'slow' | 'normal'
  upcoming: Array<{ week: number; label: string; outlook: 'busy' | 'slow' | 'normal' }>
  total_weeks: number
  capacity: number
  weekly_bills: number
  net_worth: number
  places: Array<{ id: TycoonPlaceId; name: string; blurb: string }>
  items: TycoonItem[]
  checklist: Array<{ id: string; label: string; done: boolean; place: TycoonPlaceId | null }>
  notebook: string[]
  milestones: Array<{ id: string; label: string; description: string; week: number | null }>
  ledger: TycoonLedgerEntry[]
  reports: TycoonWeekReport[]
  final_report: TycoonFinalReport | null
  spot_name: string | null
  equipment_name: string | null
  latest_report?: TycoonWeekReport
  decision?: TycoonDecision | null
}

export interface TycoonPrinciple {
  id: string
  quote: string
  lesson: string
  author: string
  work: string
  year: number
}

export interface TycoonDecision {
  verdict: 'good' | 'risky' | 'bad'
  title: string
  action: string
  why: string
  principle: TycoonPrinciple
}
