import {
  BarbellIcon,
  CarIcon,
  ClockIcon,
  ForkKnifeIcon,
  SparkleIcon,
  TreeIcon,
  UsersIcon,
  WavesIcon,
  WifiHighIcon,
} from '@phosphor-icons/react';
import AssetImage from './AssetImage.jsx';

const ICON_MAP = {
  Waves: WavesIcon,
  Sparkles: SparkleIcon,
  UtensilsCrossed: ForkKnifeIcon,
  Dumbbell: BarbellIcon,
  Trees: TreeIcon,
  Users: UsersIcon,
  Car: CarIcon,
  Wifi: WifiHighIcon,
};

/**
 * Reusable facility showcase card used on the Facilities page and Homepage preview.
 */
export function FacilityCard({ facility, compact = false }) {
  const Icon = ICON_MAP[facility.iconKey] || SparkleIcon;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border elara-hairline bg-white shadow-card transition-shadow duration-300 hover:shadow-float">
      <div className="relative aspect-[16/10] overflow-hidden bg-elara-cream">
        <AssetImage
          src={facility.image}
          alt={facility.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-elara-gold">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {facility.category}
          </span>
          <span className="inline-flex items-center gap-1 font-ui text-xs text-elara-muted">
            <ClockIcon className="h-3 w-3" aria-hidden="true" />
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
