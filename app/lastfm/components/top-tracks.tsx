import React from 'react'
import type { TrackStats } from '../types'
import { formatNumber } from '../utils'

interface TopTracksProps {
  tracks: TrackStats[]
}

export const TopTracks: React.FC<TopTracksProps> = ({ tracks }) => {
  return (
    <section className='lfm-section'>
      <h3>Top 10 tracks</h3>
      <div className='lfm-table-wrap'>
        <table className='lfm-table'>
          <thead>
            <tr>
              <th>Track</th>
              <th>Artist</th>
              <th className='num'>Minutes</th>
              <th className='num'>Plays</th>
            </tr>
          </thead>
          <tbody>
            {tracks.map((track) => (
              <tr key={`${track.artist}-${track.name}`}>
                <td>{track.name}</td>
                <td className='muted'>{track.artist}</td>
                <td className='num'>{formatNumber(track.minutes)}</td>
                <td className='num'>{formatNumber(track.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
