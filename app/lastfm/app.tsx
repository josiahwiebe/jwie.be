import { useQueryState } from 'nuqs'
import React, { useState, useEffect } from 'react'
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import AlbumChart from './components/album-chart'
import { fetchStats, updateStats } from './utils/stats'
import { clearCache, getCacheCount, cache } from './utils/cache'
import { UnmatchedTracks } from './components/unmatched-tracks'
import type { Track, Stats } from './types'
import { formatNumber } from './utils'
import { TopTracks } from './components/top-tracks'
import { TopArtists } from './components/top-artists'
import { axis, ChartTooltip } from './components/chart'
import './lastfm.css'

export default function LastFmStats() {
  const [username, setUsername] = useQueryState('username', { defaultValue: '' })
  const [apiKey, setApiKey] = useQueryState('apiKey', { defaultValue: '' })
  const [fromDate, setFromDate] = useQueryState('from', { defaultValue: '' })
  const [toDate, setToDate] = useQueryState('to', { defaultValue: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState<'fetching' | 'processing'>('fetching')
  const [cacheCount, setCacheCount] = useState(getCacheCount)
  const [partialStats, setPartialStats] = useState<Partial<Stats> | null>(null)

  useEffect(() => {
    const interval = setInterval(() => {
      setCacheCount(getCacheCount())
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  const handleFetchStats = async () => {
    setLoading(true)
    setError('')
    setStats(null)
    setPartialStats(null)
    setPhase('fetching')
    try {
      const result = await fetchStats(
        username,
        apiKey,
        new Date(fromDate),
        new Date(toDate),
        (current, total, currentPhase) => {
          setPhase(currentPhase)
          setProgress((current / total) * 100)
        },
        (partial) => setPartialStats(partial)
      )
      setStats(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const handleClearCache = () => {
    if (confirm('Are you sure you want to clear the cached track durations?')) {
      clearCache()
      setCacheCount(getCacheCount())
    }
  }

  const handleManualMatch = (track: Track, duration: number) => {
    const cacheKey = `${track.artist['#text']}-${track.name}`
    cache.set(cacheKey, duration)
    setCacheCount(getCacheCount())
    if (stats) {
      const updatedStats = updateStats(stats, track, duration)
      setStats(updatedStats)
    }
  }

  const getTimeData = () => {
    if (!stats) return { data: [], title: '', dataKey: '' }

    const msPerDay = 24 * 60 * 60 * 1000
    const daysDiff = (new Date(toDate).getTime() - new Date(fromDate).getTime()) / msPerDay

    if (daysDiff <= 28) {
      const dailyData = stats.dailyStats || []
      return {
        data: dailyData,
        title: 'Minutes listened per day',
        dataKey: 'date',
      }
    } else {
      return {
        data: stats.monthlyStats,
        title: 'Minutes listened per month',
        dataKey: 'month',
      }
    }
  }

  const { data: timeData, title: timeChartTitle, dataKey: timeDataKey } = getTimeData()
  const shown = partialStats || stats

  return (
    <div className='lfm'>
      <form
        className='lfm-form'
        onSubmit={(e) => {
          e.preventDefault()
          handleFetchStats()
        }}>
        <div className='lfm-fields'>
          <label className='lfm-field'>
            <span>Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete='username' required />
          </label>
          <label className='lfm-field'>
            <span>API key</span>
            <input value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete='off' required />
          </label>
          <label className='lfm-field'>
            <span>From</span>
            <input type='date' value={fromDate} onChange={(e) => setFromDate(e.target.value)} required />
          </label>
          <label className='lfm-field'>
            <span>To</span>
            <input type='date' value={toDate} onChange={(e) => setToDate(e.target.value)} required />
          </label>
        </div>
        <div className='lfm-actions'>
          <button type='submit' className='lfm-button primary' disabled={loading}>
            {loading ? 'Calculating…' : 'Calculate stats'}
          </button>
          <span className='lfm-cache'>
            {formatNumber(cacheCount)} track durations cached
            <button type='button' className='lfm-button' onClick={handleClearCache} disabled={cacheCount === 0}>
              Clear cache
            </button>
          </span>
        </div>
      </form>

      {loading && (
        <div className='lfm-progress' role='status'>
          <div className='lfm-progress-bar'>
            <div style={{ width: `${progress}%` }} />
          </div>
          <p>
            {phase === 'fetching' ? 'Getting recent scrobbles' : 'Processing tracks'} · {progress.toFixed(0)}%
          </p>
        </div>
      )}

      {error && (
        <p className='lfm-error' role='alert'>
          {error}
        </p>
      )}

      {shown && (
        <>
          <dl className='lfm-stats'>
            <StatCard title='Listening time' subtitle='minutes' value={shown.totalMinutes || 0} />
            <StatCard title='Tracks played' value={formatNumber(shown.totalTracks || 0)} />
            <StatCard title='Artists' value={formatNumber(Object.keys(shown.artists || {}).length)} />
            <StatCard title='Different tracks' value={formatNumber(shown.uniqueTracks || 0)} />
          </dl>

          {stats && (
            <div className='lfm-charts'>
              <section className='lfm-section'>
                <h3>{timeChartTitle}</h3>
                <div className='lfm-chart' style={{ height: 280 }}>
                  <ResponsiveContainer width='100%' height='100%'>
                    <BarChart data={timeData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                      <XAxis dataKey={timeDataKey} {...axis} />
                      <YAxis tickFormatter={(value) => formatNumber(value)} width={48} {...axis} />
                      <Tooltip
                        cursor={{ fill: 'var(--code-bg)' }}
                        content={
                          <ChartTooltip render={(p) => [p.label, `${formatNumber(p.payload[0]?.value ?? 0)} minutes`]} />
                        }
                      />
                      <Bar dataKey='minutes' fill='var(--note)' radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <AlbumChart albums={stats.topAlbums} />
            </div>
          )}

          {stats && (
            <>
              <TopArtists artists={stats.artists} />
              <TopTracks tracks={stats.topTracks} />
            </>
          )}

          {stats && stats.unmatchedTracks.length > 0 && (
            <UnmatchedTracks tracks={stats.unmatchedTracks} onMatch={handleManualMatch} apiKey={apiKey} />
          )}
        </>
      )}
    </div>
  )
}

function StatCard({ title, value, subtitle }: { title: string; value: string | number; subtitle?: string }) {
  const displayValue = typeof value === 'number' && !isNaN(value) ? formatNumber(value) : value
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {displayValue}
        {subtitle && <span> {subtitle}</span>}
      </dd>
    </div>
  )
}
