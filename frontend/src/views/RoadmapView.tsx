import { useEffect, useState } from 'react'
import { Award, Check, CircleDollarSign, FileCheck2 } from 'lucide-react'
import { api, patch } from '../api'
import { LoadingPanel } from '../components/UiPrimitives'
import { inr } from '../format'
import type { Roadmap, RoadmapTask } from '../types'

export function RoadmapView({
  ventureId,
  roadmap,
  onRoadmapUpdate,
}: {
  ventureId: number | null
  roadmap: Roadmap | null
  onRoadmapUpdate: (next: Roadmap) => void
}) {
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({})
  const [savingId, setSavingId] = useState<number | null>(null)

  useEffect(() => {
    if (!ventureId) return
    api<Roadmap>(`/ventures/${ventureId}/roadmap`)
      .then((res) => {
        onRoadmapUpdate(res)
        const map: Record<number, string> = {}
        res.tasks.forEach((t) => {
          map[t.id] = t.evidence_note || ''
        })
        setNotesDraft(map)
      })
      .catch(() => {})
  }, [ventureId, onRoadmapUpdate])

  if (!roadmap) return <LoadingPanel label="Building adaptive validation roadmap…" />

  const toggleTask = async (task: RoadmapTask) => {
    const nextCompleted = !task.completed
    const note = notesDraft[task.id] ?? task.evidence_note ?? ''
    const optimisticTasks = roadmap.tasks.map((t) =>
      t.id === task.id ? { ...t, completed: nextCompleted, evidence_note: note } : t,
    )
    onRoadmapUpdate({
      ...roadmap,
      tasks: optimisticTasks,
      completed_count: optimisticTasks.filter((t) => t.completed).length,
      first_rupee_unlocked:
        roadmap.first_rupee_unlocked ||
        optimisticTasks.some((t, i) => (t.step_order === 6 || i === 5) && t.completed),
    })

    if (ventureId) {
      setSavingId(task.id)
      try {
        await patch(`/milestones/${task.id}`, {
          completed: nextCompleted,
          evidence_note: note,
        })
      } catch {
        // Keep optimistic state if offline
      } finally {
        setSavingId(null)
      }
    }
  }

  const saveEvidence = async (task: RoadmapTask) => {
    if (!ventureId) return
    setSavingId(task.id)
    try {
      await patch(`/milestones/${task.id}`, {
        completed: task.completed,
        evidence_note: notesDraft[task.id] ?? '',
      })
    } finally {
      setSavingId(null)
    }
  }

  const completedCount = roadmap.tasks.filter((t) => t.completed).length
  const pct = Math.round((completedCount / Math.max(1, roadmap.tasks.length)) * 100)

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Personalised First-Sale Execution Plan</span>
          <h1>{roadmap.timeline_days}-Day Path to Your First Paying Customer.</h1>
          <p>{roadmap.principle}</p>
        </div>
        <div className="progress-chip">
          {completedCount} / {roadmap.tasks.length} Milestones ({pct}%)
        </div>
      </div>

      <div className="roadmap-progress-bar">
        <div style={{ width: `${pct}%` }} />
      </div>

      {roadmap.first_rupee_unlocked && (
        <div className="achievement-banner">
          <Award />
          <div>
            <b>First sale achieved</b>
            <p>
              You validated real market demand with a genuine paid order—now protect unit margins
              and track repeat retention.
            </p>
          </div>
        </div>
      )}

      <div className="timeline">
        {roadmap.tasks.map((task, idx) => {
          const isFirstRupeeStep = (task.step_order ?? idx + 1) === 6
          return (
            <article className={task.completed ? 'done' : ''} key={task.id}>
              <button
                type="button"
                onClick={() => toggleTask(task)}
                aria-label={`Toggle milestone ${task.title}`}
              >
                {task.completed ? <Check /> : <span>{idx + 1}</span>}
              </button>
              <div className="timeline-card-body">
                <div className="timeline-meta-row">
                  <small>
                    Day {task.day} · {task.category} · {task.priority} priority
                  </small>
                  {isFirstRupeeStep && (
                    <span className="tag-pill gold">
                      <CircleDollarSign /> First Sale Milestone
                    </span>
                  )}
                </div>
                <h3>{task.title}</h3>
                <p>
                  Estimated cash outlay:{' '}
                  <b>{task.estimated_cost > 0 ? inr(task.estimated_cost) : '₹0 (Sweat equity)'}</b>
                  {task.depends_on.length > 0 && ` · Depends on Step ${task.depends_on.join(', ')}`}
                </p>
                <div className="evidence-row">
                  <input
                    placeholder="Add validation evidence (e.g. '5 hostel seniors interviewed, 3 paid ₹100 via UPI')…"
                    value={notesDraft[task.id] ?? task.evidence_note ?? ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [task.id]: e.target.value }))
                    }
                  />
                  {ventureId && (
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => saveEvidence(task)}
                      disabled={savingId === task.id}
                    >
                      <FileCheck2 /> {savingId === task.id ? 'Saving…' : 'Save Note'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
