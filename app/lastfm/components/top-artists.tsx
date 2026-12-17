import React from 'react'
import type { ArtistStats } from '../types'
import { formatNumber } from '../utils'

interface TopArtistsProps {
  artists: { [key: string]: ArtistStats }
}

export const TopArtists: React.FC<TopArtistsProps> = ({ artists }) => {
  return (
    <section className='lfm-section'>
      <h3>Top 10 artists</h3>
      <div className='lfm-table-wrap'>
        <table className='lfm-table'>
          <thead>
            <tr>
              <th>Artist</th>
              <th className='num'>Minutes</th>
              <th className='num'>Plays</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(artists)
              .sort((a, b) => b[1].minutes - a[1].minutes)
              .slice(0, 10)
              .map(([artist, data]) => (
                <tr key={artist}>
                  <td>{artist}</td>
                  <td className='num'>{formatNumber(data.minutes)}</td>
                  <td className='num'>{formatNumber(data.count)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
