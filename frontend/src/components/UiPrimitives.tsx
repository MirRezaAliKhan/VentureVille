import React from 'react'
import { HelpCircle, LoaderCircle } from 'lucide-react'
import { inr } from '../format'

export function Logo({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="logo">
      <span>V</span>
      <div>
        <b>VentureVille</b>
        {subtitle && <small>Planner</small>}
      </div>
    </div>
  )
}

export function MetricCard({
  label,
  value,
  detail,
  tone = '',
  tooltip,
}: {
  label: string
  value: string
  detail?: string
  tone?: '' | 'green' | 'red' | 'amber' | 'purple'
  tooltip?: string
}) {
  return (
    <article className={`metric ${tone}`}>
      <span className="metric-label-row">
        {label}
        {tooltip && (
          <span className="tooltip-wrap" title={tooltip} aria-label={tooltip}>
            <HelpCircle />
          </span>
        )}
      </span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  )
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
}) {
  return (
    <div className="card-title">
      <div>
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action || <span className="card-dots">•••</span>}
    </div>
  )
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  format = 'number',
  suffix = '',
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  format?: 'inr' | 'number'
  suffix?: string
  onChange: (value: number) => void
}) {
  const display = format === 'inr' ? inr(value) : `${Math.round(value * 100) / 100}${suffix}`
  return (
    <label className="slider">
      <span>
        {label}
        <b>{display}</b>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <small>
        <i>{format === 'inr' ? inr(min) : `${min}${suffix}`}</i>
        <i>{format === 'inr' ? inr(max) : `${max}${suffix}`}</i>
      </small>
    </label>
  )
}

export function LoadingPanel({ label = 'Running deterministic financial model…' }: { label?: string }) {
  return (
    <div className="card loading-card" role="status">
      <LoaderCircle className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
