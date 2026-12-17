import React, { useState } from 'react'
import type { Track, MusicBrainzRecording } from '../types'
import { formatNumber } from '../utils'
import { searchMusicBrainz } from '../utils/music-brainz'

interface UnmatchedTracksProps {
  tracks: Track[]
  onMatch: (track: Track, duration: number) => void
  apiKey: string
}

export const UnmatchedTracks: React.FC<UnmatchedTracksProps> = ({ tracks, onMatch }) => {
  const [manualDurations, setManualDurations] = useState<{ [key: string]: string }>({})
  const [recordings, setRecordings] = useState<{ [key: string]: MusicBrainzRecording[] }>({})
  const [loading, setLoading] = useState<{ [key: string]: boolean }>({})
  const [showModal, setShowModal] = useState<string | null>(null)
  const [editedTracks, setEditedTracks] = useState<{ [key: string]: { artist: string; name: string } }>({})

  const uniqueTracks = tracks.reduce((acc, track) => {
    const key = `${track.artist['#text']}-${track.name}`
    if (!acc[key]) {
      acc[key] = track
    }
    return acc
  }, {} as { [key: string]: Track })

  const getTrackValues = (track: Track, key: string): { artist: string; name: string } => {
    const edited = editedTracks[key]
    if (edited) {
      return edited
    }
    return {
      artist: track.artist['#text'],
      name: track.name,
    }
  }

  const handleDurationChange = (key: string, value: string) => {
    setManualDurations((prev) => ({ ...prev, [key]: value }))
  }

  const handleTrackChange = (key: string, field: 'artist' | 'name', value: string) => {
    const trackData = uniqueTracks[key]
    if (!trackData) return
    setEditedTracks((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || { artist: trackData.artist['#text'], name: trackData.name }),
        [field]: value,
      },
    }))
  }

  const handleMatch = (track: Track, duration: number) => {
    onMatch(track, duration)
    const key = `${track.artist['#text']}-${track.name}`
    setManualDurations((prev) => {
      const { [key]: _, ...rest } = prev
      return rest
    })
    setRecordings((prev) => {
      const { [key]: _, ...rest } = prev
      return rest
    })
    setShowModal(null)
  }

  const handleSearchRecordings = async (track: Track) => {
    const key = `${track.artist['#text']}-${track.name}`
    const { artist, name } = getTrackValues(track, key)
    setLoading((prev) => ({ ...prev, [key]: true }))
    try {
      const results = await searchMusicBrainz(artist, name, track.mbid, track.artist.mbid)
      setRecordings((prev) => ({ ...prev, [key]: results }))
    } catch (error) {
      console.error('Error searching MusicBrainz:', error)
    } finally {
      setLoading((prev) => ({ ...prev, [key]: false }))
    }
    setShowModal(key)
  }

  const modalTrack = showModal ? uniqueTracks[showModal] : undefined
  const modalRecordings = showModal ? recordings[showModal] : undefined

  return (
    <section className='lfm-section'>
      <h3>Unmatched tracks</h3>
      <p className='lfm-note'>
        Tracks without a known duration. Type one in minutes, or look the track up on MusicBrainz.
      </p>
      <div className='lfm-table-wrap'>
        <table className='lfm-table lfm-edit'>
          <thead>
            <tr>
              <th>Artist</th>
              <th>Track</th>
              <th>Minutes</th>
              <th>
                <span className='sr-only'>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.values(uniqueTracks).map((track) => {
              const key = `${track.artist['#text']}-${track.name}`
              const values = getTrackValues(track, key)
              return (
                <tr key={key}>
                  <td>
                    <input
                      aria-label='Artist'
                      value={values.artist}
                      onChange={(e) => handleTrackChange(key, 'artist', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label='Track'
                      value={values.name}
                      onChange={(e) => handleTrackChange(key, 'name', e.target.value)}
                    />
                  </td>
                  <td className='duration'>
                    <input
                      aria-label='Duration in minutes'
                      type='number'
                      min='0'
                      step='0.01'
                      value={manualDurations[key] || ''}
                      onChange={(e) => handleDurationChange(key, e.target.value)}
                      placeholder='3.5'
                    />
                  </td>
                  <td>
                    <span className='lfm-row-actions'>
                      <button
                        type='button'
                        className='lfm-button primary'
                        onClick={() => handleMatch(track, parseFloat(manualDurations[key] ?? '0'))}
                        disabled={!manualDurations[key]}>
                        Save
                      </button>
                      <button
                        type='button'
                        className='lfm-button'
                        onClick={() => handleSearchRecordings(track)}
                        disabled={loading[key]}>
                        {loading[key] ? 'Searching…' : 'MusicBrainz'}
                      </button>
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {showModal && modalTrack && (
        <div className='lfm-modal' role='dialog' aria-modal='true' aria-labelledby='lfm-modal-title'>
          <div className='lfm-modal-backdrop' onClick={() => setShowModal(null)} />
          <div className='lfm-modal-panel'>
            <h3 id='lfm-modal-title'>Choose a matching recording</h3>
            <dl className='lfm-modal-track'>
              <div>
                <dt>Track</dt>
                <dd>{modalTrack.name}</dd>
              </div>
              <div>
                <dt>Artist</dt>
                <dd>{modalTrack.artist['#text']}</dd>
              </div>
              <div>
                <dt>Album</dt>
                <dd>{modalTrack.album['#text'] || '—'}</dd>
              </div>
            </dl>
            {modalRecordings && modalRecordings.length > 0 ? (
              <ul className='lfm-recordings'>
                {modalRecordings.map((recording) => (
                  <li key={recording.id}>
                    <button type='button' onClick={() => handleMatch(modalTrack, recording.length / 60000)}>
                      <span>{recording.title}</span>
                      <span className='muted'>
                        {recording.album['#text']} · {recording.artist['#text']}
                      </span>
                      <span className='num'>{formatNumber(recording.length / 60000)} min</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className='lfm-note'>No matching recordings found. Type a duration in the table instead.</p>
            )}
            <div className='lfm-modal-actions'>
              <button type='button' className='lfm-button' onClick={() => setShowModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
