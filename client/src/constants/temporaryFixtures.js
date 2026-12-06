import { MEDIA_ASSETS } from './media.js';
import { USD_TO_INR_RATE } from './currency.js';

/**
 * Local development fixtures for room previews and static hotel editorial content.
 * Live room search and booking use the backend by default; room fixtures require
 * VITE_USE_FIXTURES=true in a development build.
 */

export const ROOM_CATEGORIES = [
  'All Suites & Rooms',
  'Regular',
  'King',
  'Queen',
  'Deluxe',
  'Suite',
];

export const BED_TYPES = ['All Bed Types', 'King Bed', 'Twin Double Beds', 'California King'];

export const ALL_ROOM_AMENITIES = [
  'Private Terrace',
  'Soaking Tub',
  'Forest View',
  'Espresso Bar',
  'Rain Shower',
  'Fireplace',
  'Courtyard Access',
  'Organic Linen',
];

export const ROOMS_FIXTURE = [
  {
    roomId: 'elara-canopy-suite',
    name: 'The Elara Canopy Suite',
    category: 'Regular',
    tagline: 'Wrap-around cypress views with travertine soaking sanctuary.',
    description:
      'Perched on the upper quiet wing, the Elara Canopy Suite pairs hand-troweled lime plaster walls with floor-to-ceiling cedar-framed glass opening onto a private canopy balcony. Designed for unhurried mornings and restorative evenings.',
    pricePerNight: Math.round(680 * USD_TO_INR_RATE),
    maxOccupancy: 3,
    bedType: 'California King',
    numberOfBeds: 1,
    roomSizeSqFt: 840,
    roomSizeLabel: '840 sq ft / 78 m²',
    floor: 'Upper Wing — Level 3',
    view: 'Cypress Forest & Courtyard',
    featured: true,
    mainImage: MEDIA_ASSETS.rooms.elaraSuite,
    gallery: [
      MEDIA_ASSETS.rooms.elaraSuite,
      MEDIA_ASSETS.rooms.elaraSuiteBath,
      MEDIA_ASSETS.rooms.elaraSuiteTerrace,
    ],
    amenities: [
      'Private Terrace',
      'Soaking Tub',
      'Forest View',
      'Espresso Bar',
      'Rain Shower',
      'Organic Linen',
    ],
    features: [
      'Hand-loomed Belgian organic linen bedding',
      'Deep travertine freestanding soaking tub',
      'Private furnished limestone balcony',
      'Curated botanical bath apothecary',
      'Artisanal pour-over & espresso station',
      'Acoustic cedar ceiling & blackout drapery',
    ],
  },
  {
    roomId: 'forest-terrace-king',
    name: 'Forest Terrace King',
    category: 'King',
    tagline: 'Sunlit oak interiors opening onto pine-scented private decks.',
    description:
      'Thoughtfully proportioned for solo retreats or couples, our Forest Terrace King balances warm smoked-oak millwork with calm ivory textiles and direct access to an elevated timber terrace overlooking the grove.',
    pricePerNight: Math.round(460 * USD_TO_INR_RATE),
    maxOccupancy: 2,
    bedType: 'King Bed',
    numberOfBeds: 1,
    roomSizeSqFt: 540,
    roomSizeLabel: '540 sq ft / 50 m²',
    floor: 'East Wing — Level 2',
    view: 'Pine & Olive Grove',
    featured: true,
    mainImage: MEDIA_ASSETS.rooms.forestTerrace,
    gallery: [
      MEDIA_ASSETS.rooms.forestTerrace,
      MEDIA_ASSETS.rooms.elaraSuiteTerrace,
      MEDIA_ASSETS.rooms.elaraSuiteBath,
    ],
    amenities: ['Private Terrace', 'Forest View', 'Rain Shower', 'Espresso Bar', 'Organic Linen'],
    features: [
      'Custom walnut platform king bed',
      'Walk-in limestone rain shower',
      'Reading alcove with velvet lounge chair',
      'Heated stone bathroom floors',
      'High-speed fiber Wi-Fi & bedside brass dimmers',
    ],
  },
  {
    roomId: 'botanical-garden-pavilion',
    name: 'Botanical Garden Pavilion',
    category: 'Queen',
    tagline: 'Ground-level sanctuary nestled beside tranquil olive courtyards.',
    description:
      'Step directly from warm travertine interiors into a secluded walled garden patio. The Pavilion features a timber fireplace, custom linen daybeds, and bespoke botanical scents crafted exclusively for Hotel Elara.',
    pricePerNight: Math.round(590 * USD_TO_INR_RATE),
    maxOccupancy: 3,
    bedType: 'King Bed',
    numberOfBeds: 1,
    roomSizeSqFt: 710,
    roomSizeLabel: '710 sq ft / 66 m²',
    floor: 'Ground Level — Garden Wing',
    view: 'Private Walled Garden',
    featured: true,
    mainImage: MEDIA_ASSETS.rooms.gardenPavilion,
    gallery: [
      MEDIA_ASSETS.rooms.gardenPavilion,
      MEDIA_ASSETS.facilities.garden,
      MEDIA_ASSETS.rooms.elaraSuiteBath,
    ],
    amenities: [
      'Courtyard Access',
      'Fireplace',
      'Soaking Tub',
      'Rain Shower',
      'Organic Linen',
    ],
    features: [
      'Private walled herb & olive patio',
      'Wood-burning architectural hearth',
      'Indoor-outdoor limestone shower garden',
      'Dedicated yoga & meditation mats',
      'Complimentary morning botanical tea service',
    ],
  },
  {
    roomId: 'skyline-ridge-penthouse',
    name: 'Skyline Ridge Penthouse',
    category: 'Deluxe',
    tagline: 'Expansive top-floor residence with dining salon and wrap terrace.',
    description:
      'Our flagship architectural residence spans the top corner of Hotel Elara. Ideal for extended stays or intimate celebrations, it includes a separate living salon, dining table for six, pantry bar, and panoramic ridge views.',
    pricePerNight: Math.round(980 * USD_TO_INR_RATE),
    maxOccupancy: 4,
    bedType: 'California King',
    numberOfBeds: 2,
    roomSizeSqFt: 1280,
    roomSizeLabel: '1,280 sq ft / 119 m²',
    floor: 'Penthouse Level — Level 4',
    view: 'Panoramic Coastal Ridge',
    featured: true,
    mainImage: MEDIA_ASSETS.rooms.skylinePenthouse,
    gallery: [
      MEDIA_ASSETS.rooms.skylinePenthouse,
      MEDIA_ASSETS.rooms.elaraSuite,
      MEDIA_ASSETS.rooms.elaraSuiteTerrace,
    ],
    amenities: [
      'Private Terrace',
      'Fireplace',
      'Soaking Tub',
      'Espresso Bar',
      'Forest View',
      'Organic Linen',
    ],
    features: [
      'Separate living salon and six-seat dining table',
      'Primary bedroom + convertible guest study suite',
      'Dual-aspect wrap-around stone terrace',
      'Private wine & artisanal pantry bar',
      'Priority spa & Veranda dining reservations',
    ],
  },
  {
    roomId: 'botanical-king-atelier',
    name: 'Botanical King Atelier',
    category: 'King',
    tagline: 'Quiet studio proportions with warm plaster textures and desk alcove.',
    description:
      'Crafted for reflective travelers seeking understated elegance, the Botanical King Atelier features tall arched windows, bespoke ceramic lighting, and a generous work-and-reading table in solid white oak.',
    pricePerNight: Math.round(410 * USD_TO_INR_RATE),
    maxOccupancy: 2,
    bedType: 'King Bed',
    numberOfBeds: 1,
    roomSizeSqFt: 480,
    roomSizeLabel: '480 sq ft / 45 m²',
    floor: 'West Wing — Level 2',
    view: 'Courtyard & Reflecting Pool',
    featured: false,
    mainImage: MEDIA_ASSETS.rooms.botanicalKing,
    gallery: [
      MEDIA_ASSETS.rooms.botanicalKing,
      MEDIA_ASSETS.rooms.elaraSuiteBath,
      MEDIA_ASSETS.aboutArchitecture,
    ],
    amenities: ['Espresso Bar', 'Rain Shower', 'Organic Linen', 'Courtyard Access'],
    features: [
      'King bed with hypoallergenic down-alternative pillows',
      'Solid oak writing desk and reading lamp',
      'Walk-in limestone shower with brass fixtures',
      'Curated vinyl & bedside acoustic speaker',
    ],
  },
  {
    roomId: 'courtyard-twin-residence',
    name: 'Courtyard Twin Residence',
    category: 'Suite',
    tagline: 'Two serene double beds framing tranquil limestone colonnade views.',
    description:
      'Ideal for companions or family stays, the Courtyard Twin Residence provides generous floor space, dual stone vanity sinks, and restful ivory textiles overlooking our central reflecting courtyard.',
    pricePerNight: Math.round(440 * USD_TO_INR_RATE),
    maxOccupancy: 4,
    bedType: 'Twin Double Beds',
    numberOfBeds: 2,
    roomSizeSqFt: 560,
    roomSizeLabel: '560 sq ft / 52 m²',
    floor: 'East Wing — Level 1',
    view: 'Central Reflecting Courtyard',
    featured: false,
    mainImage: MEDIA_ASSETS.rooms.courtyardDouble,
    gallery: [
      MEDIA_ASSETS.rooms.courtyardDouble,
      MEDIA_ASSETS.aboutArchitecture,
      MEDIA_ASSETS.rooms.elaraSuiteBath,
    ],
    amenities: ['Courtyard Access', 'Rain Shower', 'Espresso Bar', 'Organic Linen'],
    features: [
      'Two bespoke double beds in organic cotton sateen',
      'Double limestone vanity & spacious dressing closet',
      'Juliet balcony facing the olive courtyard',
      'Quiet climate control & purified air system',
    ],
  },
];

export const FACILITIES_FIXTURE = [
  {
    id: 'swimming-pool',
    name: 'Heated Limestone Pool',
    category: 'Water & Leisure',
    hours: '6:30 AM – 9:30 PM',
    summary:
      'A 24-meter mineral-heated outdoor pool framed by weathered limestone loungers, shaded linen cabanas, and towering Mediterranean cypress.',
    highlights: ['Saltwater mineral filtration', 'Heated year-round to 82°F', 'Poolside herbal tea & towel service'],
    image: MEDIA_ASSETS.facilities.pool,
    iconKey: 'Waves',
  },
  {
    id: 'botanical-spa',
    name: 'Elara Botanical Spa',
    category: 'Wellness & Thermal',
    hours: '9:00 AM – 8:00 PM',
    summary:
      'Five tranquil stone treatment suites offering cedarwood steam rituals, cold plunge therapy, and custom coastal botanical massages.',
    highlights: ['Thermal cedar sauna & steam', 'Private couples hydrotherapy suite', 'Organic botanical skincare apothecary'],
    image: MEDIA_ASSETS.facilities.spa,
    iconKey: 'Sparkles',
  },
  {
    id: 'veranda-restaurant',
    name: 'Veranda Dining Room',
    category: 'Culinary',
    hours: '7:00 AM – 10:30 PM',
    summary:
      'Seasonal coastal gastronomy celebrating local organic farms, wood-fired hearth cooking, and a cellar of biodynamic regional vintages.',
    highlights: ['Complimentary artisan morning service', 'Wood-fired evening tasting menu', 'Private conservatory dining'],
    image: MEDIA_ASSETS.dining.interior,
    iconKey: 'UtensilsCrossed',
  },
  {
    id: 'fitness-centre',
    name: 'Movement & Fitness Studio',
    category: 'Movement',
    hours: '24 Hours (Keycard Access)',
    summary:
      'Sun-drenched movement studio outfitted with crafted walnut rowing machines, Pilates reformers, free weights, and guided morning breathwork.',
    highlights: ['Natural garden daylight', 'Small-group morning yoga', 'Private trainer sessions on request'],
    image: MEDIA_ASSETS.facilities.fitness,
    iconKey: 'Dumbbell',
  },
  {
    id: 'cypress-garden',
    name: 'Walled Cypress Gardens',
    category: 'Grounds & Sanctuary',
    hours: 'Open Dusk to Dawn',
    summary:
      'Two acres of terraced lavender walks, heritage olive groves, and quiet stone reading benches designed for morning strolls and reflection.',
    highlights: ['Curated coastal flora', 'Evening lantern walkways', 'Quiet meditation alcoves'],
    image: MEDIA_ASSETS.facilities.garden,
    iconKey: 'Trees',
  },
  {
    id: 'conference-salon',
    name: 'The Atelier & Boardroom',
    category: 'Private Gatherings',
    hours: 'By Reservation',
    summary:
      'Acoustic-paneled executive salons and sunlit conservatory spaces tailored for leadership retreats, intimate salons, and bespoke events.',
    highlights: ['Up to 32 guests in boardroom or salon style', 'Integrated hidden 4K presentation suite', 'Dedicated culinary catering'],
    image: MEDIA_ASSETS.facilities.conference,
    iconKey: 'Users',
  },
  {
    id: 'valet-parking',
    name: 'Private Valet & EV Charging',
    category: 'Arrival & Transport',
    hours: '24 Hours Daily',
    summary:
      'Discreet underground arrival court with complimentary valet service, dedicated high-speed EV chargers, and coastal bicycle rentals.',
    highlights: ['Level 2 & fast EV charging bays', 'Complimentary electric cruiser bikes', 'Private airport transfer coordination'],
    image: MEDIA_ASSETS.heroSanctuary,
    iconKey: 'Car',
  },
  {
    id: 'fiber-wifi',
    name: 'Property-Wide Fiber Wi-Fi',
    category: 'Connectivity',
    hours: 'Always Available',
    summary:
      'Seamless, low-latency enterprise fiber connectivity throughout every suite, garden terrace, and meeting salon without intrusive hardware.',
    highlights: ['Symmetrical 1 Gbps wireless coverage', 'Private VLAN support for boardrooms', 'In-suite minimalist brass charging'],
    image: MEDIA_ASSETS.aboutArchitecture,
    iconKey: 'Wifi',
  },
];

export const DINING_FIXTURE = {
  restaurantName: 'Veranda at Hotel Elara',
  cuisine: 'Seasonal Coastal Mediterranean & Hearth-Fired Californian',
  chefNote:
    'Guided by what grows within forty miles of our courtyard—wild-caught Pacific seafood, heirloom stone fruit, olive oil pressed from neighboring groves, and slow-fermented sourdough.',
  openingHours: [
    { service: 'Morning Table & Espresso', hours: '7:00 AM – 11:00 AM' },
    { service: 'Courtyard Lunch', hours: '12:00 PM – 3:00 PM' },
    { service: 'Apéritif & Conservatory Bar', hours: '4:30 PM – 11:30 PM' },
    { service: 'Evening Hearth Dinner', hours: '5:30 PM – 10:00 PM' },
  ],
  categories: ['All', 'Morning Table', 'Evening Hearth', 'Cellar & Botanicals'],
  menuItems: [
    {
      id: 'smoked-trout-tartine',
      category: 'Morning Table',
      name: 'Artisan Levain & Smoked Coastal Trout',
      description: 'Cultured fennel butter, soft-poached farm egg, pickled shallots, garden dill.',
      price: Math.round(26 * USD_TO_INR_RATE),
      dietary: 'Chef Signature',
      image: MEDIA_ASSETS.dining.dishTwo,
    },
    {
      id: 'cardamom-brioche',
      category: 'Morning Table',
      name: 'Warm Cardamom Morning Brioche',
      description: 'Orange blossom glaze, whipped mascarpone, toasted Marcona almonds.',
      price: Math.round(18 * USD_TO_INR_RATE),
      dietary: 'Vegetarian',
      image: MEDIA_ASSETS.dining.dishTwo,
    },
    {
      id: 'hearth-sea-bass',
      category: 'Evening Hearth',
      name: 'Oak-Roasted Pacific Sea Bass',
      description: 'Saffron fennel broth, charred baby leeks, preserved Meyer lemon oil.',
      price: Math.round(48 * USD_TO_INR_RATE),
      dietary: 'Gluten-Free',
      image: MEDIA_ASSETS.dining.dishOne,
    },
    {
      id: 'herb-crusted-lamb',
      category: 'Evening Hearth',
      name: 'Rosemary & Thyme Coastal Rack of Lamb',
      description: 'Roasted sunchoke purée, charred cipollini, black olive jus.',
      price: Math.round(54 * USD_TO_INR_RATE),
      dietary: 'Hearth Specialty',
      image: MEDIA_ASSETS.dining.dishOne,
    },
    {
      id: 'wild-mushroom-risotto',
      category: 'Evening Hearth',
      name: 'Foraged Chanterelle Carnaroli Risotto',
      description: 'Aged Parmigiano, winter truffle oil, crispy sage leaves.',
      price: Math.round(38 * USD_TO_INR_RATE),
      dietary: 'Vegetarian',
      image: MEDIA_ASSETS.dining.dishOne,
    },
    {
      id: 'cypress-negroni',
      category: 'Cellar & Botanicals',
      name: 'The Elara Cypress Negroni',
      description: 'Botanical dry gin, infused rosemary vermouth, bitter citrus peel, crystal ice.',
      price: Math.round(22 * USD_TO_INR_RATE),
      dietary: 'Signature Cocktail',
      image: MEDIA_ASSETS.dining.cocktail,
    },
    {
      id: 'fig-leaf-spritz',
      category: 'Cellar & Botanicals',
      name: 'Garden Fig Leaf Zero-Proof Spritz',
      description: 'Cold-pressed white verjus, courtyard fig leaf cordial, sparkling mineral water.',
      price: Math.round(17 * USD_TO_INR_RATE),
      dietary: 'Zero-Proof',
      image: MEDIA_ASSETS.dining.cocktail,
    },
  ],
};

export const GALLERY_FIXTURE = [
  {
    id: 'gal-1',
    title: 'The Reflecting Courtyard',
    category: 'Architecture',
    image: MEDIA_ASSETS.heroSanctuary,
  },
  {
    id: 'gal-2',
    title: 'Elara Canopy Suite',
    category: 'Suites',
    image: MEDIA_ASSETS.rooms.elaraSuite,
  },
  {
    id: 'gal-3',
    title: 'Limestone Mineral Pool',
    category: 'Sanctuary',
    image: MEDIA_ASSETS.facilities.pool,
  },
  {
    id: 'gal-4',
    title: 'Evening at Veranda',
    category: 'Dining',
    image: MEDIA_ASSETS.dining.interior,
  },
  {
    id: 'gal-5',
    title: 'Travertine Bath Rituals',
    category: 'Suites',
    image: MEDIA_ASSETS.rooms.elaraSuiteBath,
  },
  {
    id: 'gal-6',
    title: 'Walled Cypress Walks',
    category: 'Grounds',
    image: MEDIA_ASSETS.facilities.garden,
  },
];

export const TESTIMONIALS_FIXTURE = [
  {
    id: 'test-1',
    quote:
      'Every proportion at Hotel Elara feels deeply considered—from the silence of the limestone courtyard at dawn to the warmth of the hearth at dusk. It is rare to find luxury so effortless and unhurried.',
    guest: 'Claire Beaumont',
    origin: 'Zurich, Switzerland',
    stayNote: 'Stayed in The Elara Canopy Suite',
  },
  {
    id: 'test-2',
    quote:
      'We arrived seeking three quiet days away from the city and left feeling completely restored. The botanical spa steam ritual and Veranda morning breakfast set a new benchmark for boutique hospitality.',
    guest: 'Julian & Maya Chen',
    origin: 'San Francisco, CA',
    stayNote: 'Stayed in Botanical Garden Pavilion',
  },
  {
    id: 'test-3',
    quote:
      'Impeccable architectural restraint without ever feeling cold. The staff remembered our morning espresso preference by the second day—thoughtful hospitality in the truest sense.',
    guest: 'Henrik Lindqvist',
    origin: 'Copenhagen, Denmark',
    stayNote: 'Stayed in Forest Terrace King',
  },
];

