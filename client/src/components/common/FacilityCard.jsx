import {
  Car,
  Clock,
  Dumbbell,
  Sparkles,
  Trees,
  Users,
  UtensilsCrossed,
  Waves,
  Wifi,
} from 'lucide-react';
import AssetImage from './AssetImage.jsx';

const ICON_MAP = {
  Waves,
  Sparkles,
  UtensilsCrossed,
  Dumbbell,
  Trees,
  Users,
  Car,
  Wifi,
};

/**
 * Reusable facility showcase card used on the Facilities page and Homepage preview.
 */
export function FacilityCard({ facility, compact = false }) {
  const Icon = ICON_MAP[facility.iconKey] || Sparkles;

  return (
    <article className="group flex flex-col overflow-hidden rounded-sm border elara-hairline bg-white">
      <div className="relative aspect-[16/10] overflow-hidden bg-elara-cream">
        <AssetImage
          src={facility.image}
          alt={facility.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.03]"
        />
        <div className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-sm bg-elara-dark/85 text-elara-gold-light backdrop-blur-sm">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="font-ui text-[11px] font-medium uppercase tracking-[0.16em] text-elara-gold">
            {facility.category}
          </span>
          <span className="inline-flex items-center gap-1 font-ui text-xs text-elara-muted">
            <Clock className="h-3 w-3 text-elara-gold" aria-hidden="true" />
            {facility.hours}
          </span>
        </div>

        <h3 className="mt-2 font-display text-2xl font-normal text-elara-dark">
          {facility.name}
        </h3>

        <p className="mt-2.5 text-sm leading-relaxed text-elara-muted">
          {facility.summary}
        </p>

        {!compact && facility.highlights?.length > 0 && (
          <ul className="mt-5 space-y-1.5 border-t elara-hairline pt-4 text-xs text-elara-charcoal">
            {facility.highlights.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-elara-gold" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default FacilityCard;

