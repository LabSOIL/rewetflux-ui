// The logos at the foot of the landing page: EPFL, the two labs that lead the project, and E4S.
// Each logo links to its site; `scale` sets a logo taller than the rest (1 when absent), and
// `partner` marks the ones the project overlay shows under Partners.
export const LOGOS = [
  { href: 'https://www.epfl.ch', src: './epfl.png', alt: 'EPFL' },
  {
    href: 'https://www.epfl.ch/labs/soil/',
    src: './soil.png',
    alt: 'SOIL, Soil Biogeochemistry Laboratory, EPFL',
    scale: 1.6,
    partner: true,
  },
  {
    href: 'https://www.epfl.ch/labs/change/',
    src: './change.svg',
    alt: 'CHANGE, Laboratory of Catchment Hydrology and Geomorphology, EPFL',
    partner: true,
  },
  { href: 'https://e4s.center/', src: './e4s.svg', alt: 'E4S, Enterprise for Society Center', partner: true },
];

export const PARTNERS = LOGOS.filter(logo => logo.partner);
