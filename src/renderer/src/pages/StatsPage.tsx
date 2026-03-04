import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpen, Clock, Flame, TrendingUp, BarChart3 } from 'lucide-react'
import { Button } from '../components/UI/Button'
import { cn } from '../utils/cn'
import type { StatsOverview } from '@shared/types'

export function StatsPage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<StatsOverview | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const data = await window.api.getStatsOverview()
        setStats(data)
      } catch { /* ignore */ }
      setLoading(false)
    }
    load()
  }, [])

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="w-6 h-6 border-2 border-border border-t-[var(--color-accent)] rounded-full animate-spin-slow" />
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="flex flex-col h-full bg-bg">
        <div
          className="flex items-center gap-3 px-5 border-b border-border bg-surface shrink-0 no-drag"
          style={{ paddingTop: 42, paddingBottom: 12 }}
        >
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} />
          </Button>
          <h1 className="text-base font-semibold text-text-primary">Reading Statistics</h1>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-text-muted">Unable to load statistics</p>
        </div>
      </div>
    )
  }

  function formatTime(ms: number) {
    const hours = Math.floor(ms / 3600000)
    const mins = Math.floor((ms % 3600000) / 60000)
    if (hours > 0) return `${hours}h ${mins}m`
    return `${mins}m`
  }

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-5 border-b border-border bg-surface shrink-0 no-drag"
        style={{ paddingTop: 42, paddingBottom: 12 }}
      >
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} />
        </Button>
        <h1 className="text-base font-semibold text-text-primary">Reading Statistics</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-5 max-w-3xl mx-auto w-full space-y-6">
        {/* Overview cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            icon={BookOpen}
            label="Total Books"
            value={String(stats.totalBooks)}
            accent
          />
          <StatCard
            icon={TrendingUp}
            label="Pages Read"
            value={String(stats.totalPagesRead)}
          />
          <StatCard
            icon={Clock}
            label="Total Time"
            value={formatTime(stats.totalReadingTime)}
          />
          <StatCard
            icon={Flame}
            label="Streak"
            value={`${stats.streakDays} day${stats.streakDays !== 1 ? 's' : ''}`}
            accent={stats.streakDays > 0}
          />
        </div>

        {/* This week */}
        <div className="bg-surface border border-border rounded-xl p-5">
          <h2 className="text-sm font-semibold text-text-primary mb-3">This Week</h2>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="text-2xl font-bold text-text-primary">{stats.sessionsThisWeek}</p>
              <p className="text-xs text-text-muted">Sessions</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-text-primary">{stats.pagesThisWeek}</p>
              <p className="text-xs text-text-muted">Pages</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-accent">{stats.booksCompleted}</p>
              <p className="text-xs text-text-muted">Books Completed</p>
            </div>
          </div>
        </div>

        {/* Per book breakdown */}
        {stats.perBookStats.length > 0 && (
          <div className="bg-surface border border-border rounded-xl p-5">
            <h2 className="text-sm font-semibold text-text-primary mb-3">Per Book</h2>
            <div className="space-y-3">
              {stats.perBookStats
                .sort((a, b) => b.lastRead - a.lastRead)
                .map((book) => (
                  <div key={book.bookId} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-b-0">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-text-primary truncate">{book.title}</p>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-text-muted">{book.pagesRead} pages</span>
                        <span className="text-xs text-text-muted">{book.sessions} sessions</span>
                        <span className="text-xs text-text-muted">{formatTime(book.totalTime)}</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-text-muted">
                      {new Date(book.lastRead).toLocaleDateString()}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {stats.totalBooks === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <BarChart3 size={40} className="text-text-muted opacity-30 mb-3" />
            <p className="text-sm text-text-muted">No reading data yet</p>
            <p className="text-xs text-text-muted mt-1">Start reading a book to see your stats</p>
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent = false
}: {
  icon: React.ElementType
  label: string
  value: string
  accent?: boolean
}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} className={accent ? 'text-accent' : 'text-text-muted'} />
        <span className="text-xs text-text-muted">{label}</span>
      </div>
      <p className={cn('text-xl font-bold', accent ? 'text-accent' : 'text-text-primary')}>{value}</p>
    </div>
  )
}
