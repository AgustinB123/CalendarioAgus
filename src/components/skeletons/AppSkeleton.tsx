import { profilePhotos } from '../../data/profilePhotos'
import { Avatar } from '../profile/Avatar'

export function AppSkeleton({ categoryCount }: { categoryCount: number }) {
  return (
    <div role="status" aria-label="Cargando agenda">
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="splash-ring rounded-full"><Avatar src={profilePhotos.avatar} /></div>
            <div className="space-y-1.5">
              <div className="shimmer h-5 w-32 rounded" />
              <div className="shimmer h-4 w-24 rounded-full" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="shimmer h-10 w-40 rounded-full sm:w-44" />
            <div className="shimmer h-10 w-36 rounded-full sm:w-40" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {/* «Todas» más una por categoría guardada. */}
          {Array.from({ length: categoryCount + 1 }, (_, index) => (
            <div key={index} className={`shimmer h-10 rounded-full ${['w-22', 'w-40', 'w-26', 'w-28'][index % 4]}`} />
          ))}
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="shimmer h-14 rounded-2xl lg:hidden" />
          <div className="panel space-y-3">
            <div className="flex flex-wrap gap-2">
              {['w-24', 'w-16', 'w-36'].map((width) => <div key={width} className={`shimmer h-10 rounded-full ${width}`} />)}
            </div>
            <div className="shimmer h-10 rounded-lg" />
            <div className="grid grid-cols-7 gap-1">
              {[0, 1, 2, 3, 4, 5, 6].map((day) => <div key={day} className="shimmer h-14 rounded-lg" />)}
            </div>
            <div className="shimmer h-80 rounded-lg" />
          </div>
          <div className="shimmer hidden h-96 rounded-2xl lg:block" />
        </div>
      </div>
    </div>
  )
}
