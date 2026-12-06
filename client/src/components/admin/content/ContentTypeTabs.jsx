import { NavLink } from 'react-router-dom';
import { ROUTES } from '../../../constants/routes.js';
import { cn } from '../../../utils/cn.js';

const CONTENT_TABS = [
  { key: 'facilities', label: 'Facilities', to: ROUTES.ADMIN_CONTENT_FACILITIES },
  { key: 'dining', label: 'Dining & Menu', to: ROUTES.ADMIN_CONTENT_DINING },
  { key: 'gallery', label: 'Gallery', to: ROUTES.ADMIN_CONTENT_GALLERY },
  { key: 'testimonials', label: 'Testimonials', to: ROUTES.ADMIN_CONTENT_TESTIMONIALS },
  { key: 'settings', label: 'Site Settings', to: ROUTES.ADMIN_CONTENT_SETTINGS },
];

export function ContentTypeTabs({ activeTab }) {
  return (
    <nav
      aria-label="Editorial content types"
      className="flex flex-wrap gap-2 border-b elara-hairline pb-3"
    >
      {CONTENT_TABS.map((tab) => {
        const isCurrent = activeTab === tab.key;
        return (
          <NavLink
            key={tab.key}
            to={tab.to}
            className={cn(
              'rounded-sm border px-4 py-2 font-ui text-xs uppercase tracking-[0.12em] transition-colors',
              isCurrent
                ? 'border-elara-forest bg-elara-forest text-elara-ivory'
                : 'border-elara-forest/20 bg-white text-elara-charcoal hover:border-elara-forest/45'
            )}
          >
            {tab.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

export default ContentTypeTabs;
