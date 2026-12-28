import Link from 'next/link'

interface PageTileProps {
  title: string
  description: string
  emoji: string
  href: string
  isPrivate?: boolean
  imageUrl?: string
  posX?: number
  posY?: number
  zoom?: number
  className?: string
  featured?: boolean
}

export default function PageTile({
  title,
  description,
  emoji,
  href,
  isPrivate,
  imageUrl,
  posX = 50,
  posY = 50,
  zoom = 100,
  className = '',
  featured = false,
}: PageTileProps) {
  const hasPhoto = Boolean(imageUrl)

  return (
    <Link
      href={href}
      className={`relative overflow-hidden rounded-2xl shadow-sm border border-light hover:shadow-md hover:border-secondary/60 transition-all duration-300 p-5 sm:p-6 flex flex-col justify-between group bg-white ${className}`}
    >
      {/* Translucent page photo background when available */}
      {hasPhoto && imageUrl && (
        <>
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:opacity-50 transition-all duration-500 pointer-events-none"
            style={{
              objectPosition: `${posX}% ${posY}%`,
              transformOrigin: `${posX}% ${posY}%`,
              transform: `scale(${Math.max(100, zoom) / 100})`,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-white/92 via-white/65 to-white/20 group-hover:from-white/88 group-hover:via-white/55 transition-colors duration-300 pointer-events-none"
          />
        </>
      )}

      {/* Top row: emoji + private badge */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <span
          className={`${featured ? 'text-4xl' : 'text-3xl'} drop-shadow-sm select-none`}
        >
          {emoji}
        </span>
        {isPrivate && (
          <span className="text-[11px] bg-white/85 backdrop-blur-sm text-secondary border border-secondary/20 px-2.5 py-0.5 rounded-full font-medium">
            🔒 private
          </span>
        )}
      </div>

      {/* Bottom row: title + description */}
      <div className="relative z-10 mt-4">
        <h2
          className={`${
            featured ? 'text-xl sm:text-2xl' : 'text-lg'
          } font-semibold text-dark group-hover:text-primary transition-colors leading-snug`}
        >
          {title}
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-dark/70 leading-relaxed line-clamp-2">
          {description}
        </p>
      </div>
    </Link>
  )
}
