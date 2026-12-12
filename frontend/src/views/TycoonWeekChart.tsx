import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export interface WeekChartDay {
  day: string
  Sold: number
  'Turned away': number
}

export default function TycoonWeekChart({ data }: { data: WeekChartDay[] }) {
  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="day" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Sold" stackId="a" fill="var(--green)" />
        <Bar dataKey="Turned away" stackId="a" fill="var(--amber)" />
      </BarChart>
    </ResponsiveContainer>
  )
}
