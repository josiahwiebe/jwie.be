import React from 'react'
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { formatNumber } from '../utils'
import type { AlbumStats } from '../types'
import { axis, ChartTooltip } from './chart'

interface AlbumChartProps {
  albums: AlbumStats[]
}

const AlbumChart: React.FC<AlbumChartProps> = ({ albums }) => {
  return (
    <section className='lfm-section'>
      <h3>Top albums by playtime</h3>
      <div className='lfm-chart' style={{ height: 360 }}>
        <ResponsiveContainer width='100%' height='100%'>
          <BarChart data={albums} layout='vertical' margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <XAxis type='number' tickFormatter={(value) => formatNumber(value)} {...axis} />
            <YAxis dataKey='name' type='category' width={140} {...axis} />
            <Tooltip
              cursor={{ fill: 'var(--code-bg)' }}
              content={
                <ChartTooltip
                  image={(p) => p[0]?.payload.imageUrl}
                  render={(p) => {
                    const album = p.payload[0]?.payload as AlbumStats
                    return [album.name, album.artist, `${formatNumber(album.minutes)} minutes`]
                  }}
                />
              }
            />
            <Bar dataKey='minutes' fill='var(--note)' radius={[0, 2, 2, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

export default AlbumChart
