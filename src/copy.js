/**
 * The words of the landing page, the project overlay and the map's info panel, in one place, so
 * that a change to the text is a change to this file. The three measurement boxes still carry
 * short descriptions of what the map shows, until the project's own text for them arrives.
 */
import { REDOX_DEPTHS, SLICE_DEPTHS } from './data';

/** `[5, 15, 25]` as "5, 15 and 25". */
export const listed = items =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

export const COPY = {
  title: ['BALMOOS', 'WETLAND MONITORING'],
  subtitle:
    'How re-wetting changes greenhouse gas emissions from a drained raised bog, at Balmoos in the Canton of Lucerne',

  // The season bar's mark of when the site was re-wetted.
  rewetting: {
    label: 'Re-wetting',
    when: 'Oct–Nov 2025',
    title: 'The site was re-wetted between mid October and mid November 2025.',
  },

  mapCard: {
    title: 'Explore the site',
  },
  aboutCard: {
    title: 'About the project',
    summary:
      'RewetFlux measures how re-wetting changes greenhouse gas emissions from a drained raised bog. At Balmoos, in the Canton of Lucerne, we monitor carbon dioxide and methane fluxes, soil redox conditions and microclimate before and after restoration.',
  },

  overlay: {
    kicker: 'The project',
    lead: "Drained wetlands are carbon sources. Re-wetting can turn them back into carbon sinks, but wetland owners and funders need quantitative evidence of how greenhouse gas fluxes respond. More than 90% of Swiss wetlands have been lost since 1850, and most of the rest are in poor condition. RewetFlux is led by the EPFL laboratories CHANGE and SOIL. It measures carbon dioxide and methane fluxes at Balmoos before and after re-wetting and links them to the hydrological and soil processes that control them. These measurements feed a spatially explicit model that relates the site's morphology to carbon and methane dynamics, providing a basis for quantifying the climate benefits of wetland restoration.",
    site: 'Balmoos, in Hasle (Canton of Lucerne), is a raised bog of national importance. Peat extraction and drainage dried it out: the peat is decomposing and releasing carbon dioxide, and bog species such as peat mosses and round-leaved sundew are under threat. In autumn 2025 the site was re-wetted. A sheet pile wall about 140 m long, covered by a peat dam, now holds back water on the west side of the path. On the east side, the old drainage ditches were dammed. The site is owned by Pro Natura.',
    scales: {
      title: 'Measuring across scales',
      text: 'We monitor Balmoos from the whole landscape down to the soil profile. Drone-mounted lidar maps the surface for hydrological analysis, and an eddy covariance tower measures fluxes across the site. Gas chambers measure carbon dioxide and methane at fixed points, and sensors record soil redox, moisture and temperature at depth.',
    },
    measured: {
      title: 'What is measured',
      text: 'At fixed points across the bog, we measure greenhouse gas exchange between the soil and the air, together with the soil conditions that control it: redox potential, temperature and moisture.',
    },
    // Each box names the variables it describes, so the map's info panel lists only those it shows.
    measures: [
      { name: 'Gas flux', detail: 'CO₂ and CH₄ exchange between the soil and the air.', variables: ['co2', 'ch4'] },
      { name: 'Redox potential', detail: `Soil redox potential at ${listed(REDOX_DEPTHS)} cm depth.`, variables: ['redox'] },
      {
        name: 'Temperature and moisture',
        detail: `Soil temperature and estimated volumetric water content (%), at ${listed(SLICE_DEPTHS)} cm depth.`,
        variables: ['temperature', 'moisture'],
      },
    ],
  },
};
