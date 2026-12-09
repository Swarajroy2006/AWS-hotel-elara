import { Link } from 'react-router-dom';
import { ArrowsOutSimpleIcon, BedIcon, UsersIcon } from '@phosphor-icons/react';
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
    <article className="group flex flex-col overflow-hidden rounded-xl border elara-hairline bg-white shadow-card transition-shadow duration-300 hover:shadow-float">
      <Link
        to={detailsUrl}
        className="relative block aspect-[4/3] overflow-hidden bg-elara-cream"
        aria-label={`View ${room.name} details`}
      >
        <AssetImage
          src={room.mainImage}
          alt={`${room.name} — ${room.category}`}
          fallbackSrc={null}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.03]"
        />
      </Link>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-ui text-xs font-medium text-elara-gold">{room.category}</p>
            <h3 className="mt-1 break-words font-display text-xl font-normal leading-snug text-elara-dark sm:text-2xl">
              <Link to={detailsUrl} className="transition-colors hover:text-elara-forest">
                {room.name}
              </Link>
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <span className="font-display text-lg text-elara-forest sm:text-xl">
              {formatCurrency(room.pricePerNight)}
            </span>
            <span className="block font-ui text-xs text-elara-muted">per night</span>
          </div>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-elara-muted">
          {room.description}
        </p>

        <dl className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t elara-hairline pt-4 font-ui text-xs text-elara-charcoal/85">
          <div className="flex items-center gap-1.5">
            <UsersIcon className="h-3.5 w-3.5 shrink-0 text-elara-muted" aria-hidden="true" />
            <span>{formatGuestCount(room.maxOccupancy)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <BedIcon className="h-3.5 w-3.5 shrink-0 text-elara-muted" aria-hidden="true" />
            <span>{room.bedType}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ArrowsOutSimpleIcon className="h-3.5 w-3.5 shrink-0 text-elara-muted" aria-hidden="true" />
            <span>{room.roomSizeSqFt} sq ft</span>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {room.amenities.slice(0, 3).map((amenity) => (
            <span
              key={amenity}
              className="rounded-full bg-elara-ivory px-3 py-1 font-ui text-xs text-elara-charcoal/80"
            >
              {amenity}
            </span>
          ))}
          {room.amenities.length > 3 && (
            <span className="px-1.5 py-1 font-ui text-xs text-elara-muted">
              +{room.amenities.length - 3} more
            </span>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-6 sm:flex-row">
          <Button to={detailsUrl} variant="outline" size="sm" className="flex-1">
            View details
          </Button>
          <Button to={`${detailsUrl}#reserve`} variant="primary" size="sm" className="flex-1">
            Book now
          </Button>
        </div>
      </div>
    </article>
  );
}

export default RoomCard;
