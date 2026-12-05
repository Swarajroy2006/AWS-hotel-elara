import { Link } from 'react-router-dom';
import { BedDouble, Maximize2, Users } from 'lucide-react';
import { ROUTES } from '../../constants/routes.js';
import { formatCurrency, formatGuestCount } from '../../utils/formatters.js';
import Button from '../common/Button.jsx';
import AssetImage from '../common/AssetImage.jsx';

/**
 * Editorial room card designed for both Homepage showcase and /rooms catalog.
 */
export function RoomCard({ room }) {
  const detailsUrl = ROUTES.getRoomDetails(room.roomId);

  return (
    <article className="group flex flex-col overflow-hidden rounded-sm border elara-hairline bg-white transition-colors duration-300 hover:border-elara-gold/60">
      <Link
        to={detailsUrl}
        className="relative block aspect-[4/3] overflow-hidden bg-elara-cream"
      >
        <AssetImage
          src={room.mainImage}
          alt={`${room.name} — ${room.category}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.03]"
        />
        <span className="absolute left-4 top-4 rounded-sm bg-elara-dark/85 px-3 py-1 font-ui text-[10px] font-medium uppercase tracking-[0.16em] text-elara-ivory backdrop-blur-sm">
          {room.category}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-2xl font-normal leading-snug text-elara-dark">
            <Link to={detailsUrl} className="hover:text-elara-forest transition-colors">
              {room.name}
            </Link>
          </h3>
          <div className="shrink-0 text-right">
            <span className="font-display text-xl text-elara-forest">
              {formatCurrency(room.pricePerNight)}
            </span>
            <span className="block font-ui text-[11px] text-elara-muted">per night</span>
          </div>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-elara-muted">
          {room.description}
        </p>

        <dl className="mt-5 grid grid-cols-3 gap-2 border-y elara-hairline py-3 font-ui text-xs text-elara-charcoal">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
            <span className="truncate">{formatGuestCount(room.maxOccupancy)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
            <span className="truncate">{room.bedType}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
            <span className="truncate">{room.roomSizeSqFt} sq ft</span>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {room.amenities.slice(0, 3).map((amenity) => (
            <span
              key={amenity}
              className="rounded-sm bg-elara-ivory px-2.5 py-1 font-ui text-[11px] text-elara-charcoal/85 border border-elara-forest/10"
            >
              {amenity}
            </span>
          ))}
          {room.amenities.length > 3 && (
            <span className="px-1.5 py-1 font-ui text-[11px] text-elara-muted">
              +{room.amenities.length - 3} more
            </span>
          )}
        </div>

        <div className="mt-auto pt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button to={detailsUrl} variant="outline" size="sm" className="flex-1">
            View Details
          </Button>
          <Button to={`${detailsUrl}#reserve`} variant="primary" size="sm" className="flex-1">
            Book Now
          </Button>
        </div>
      </div>
    </article>
  );
}

export default RoomCard;

