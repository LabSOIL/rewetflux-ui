import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Slider from '@mui/material/Slider';
import { usePhone } from '../utils/phone';
import './BottomBar.css';
import { useSelection } from '../contexts/SelectionContext';
import { COPY } from '../copy';
import { REWETTING, SEASONS, timelineAt } from '../utils/seasons';
import { FONT_SIZE, RADIUS, RAIL_WIDTH, theme } from '../theme';

// One stop per season, evenly spaced in date order, as the data holds one value per season. Each stop
// is a ring, accent where the variable shown has a value that season and grey where it has none, whose
// label is dimmed and says so; a key at the bar's corner names the two.
const marksFor = withData =>
  SEASONS.map((season, index) => ({
    value: index,
    label: withData.has(season.key) ? season.label : <span title="No data this season">{season.label}</span>,
  }));

/** Whether the bottom bar shows: whenever a variable is selected, as every variable has seasons. */
export const hasSeasonBar = variable => variable != null;

/** Bottom bar that steps the map through the seasons. */
export default function BottomBar() {
  const { variable, season, withData, selectSeason } = useSelection();
  const phone = usePhone();
  if (!hasSeasonBar(variable)) return null;
  if (phone) return <PhoneSeasonBar season={season} withData={withData} selectSeason={selectSeason} />;

  const value = SEASONS.findIndex(s => s.key === season);
  const handleChange = (_, index) => selectSeason(SEASONS[index].key);

  return (
    <div className="bottom-bar" style={bottomBarStyle} role="group" aria-label="Season">
      <div style={trackStyle}>
        {/* The re-wetting as one vertical line across the rail, where it ended on the timeline's scale. */}
        <div className="rewetting-mark" style={{ ...markStyle, left: `${rewettingAt}%` }} title={COPY.rewetting.title}>
          <span style={markTextStyle}>
            {COPY.rewetting.label} {COPY.rewetting.when}
          </span>
          <span style={lineStyle} aria-hidden="true" />
        </div>
        <DataKey style={keyStyle} />
        <Slider
        min={0}
        max={SEASONS.length - 1}
        step={1}
        marks={marksFor(withData)}
        value={value}
        onChange={handleChange}
        valueLabelDisplay="off"
        getAriaValueText={index => SEASONS[index].label + (withData.has(SEASONS[index].key) ? '' : ', no data')}
        aria-label="Season"
        sx={sliderSx(value, SEASONS.flatMap((s, index) => (withData.has(s.key) ? [] : [index])))}
        />
      </div>
    </div>
  );
}

/**
 * The key to the stops' rings: the seasons with data of the variable shown, and those with data of
 * other variables only, as every season has some.
 */
function DataKey({ className = '', style }) {
  return (
    <div className={`season-key ${className}`} style={style} aria-hidden="true">
      <span className="season-ring has-data" />
      Data for chosen variable
      <span className="season-ring" />
      Data for other variables only
    </div>
  );
}

/** The season a step of `by` from `index` lands on, held to the first and last season. */
export const stepSeason = (index, by) => Math.min(SEASONS.length - 1, Math.max(0, index + by));

/**
 * The season bar across the foot of a phone screen: the current season named above the stops,
 * which a tap or a drag moves along, a step button at each end, and the re-wetting as a line
 * across the stops with its dates under them.
 */
function PhoneSeasonBar({ season, withData, selectSeason }) {
  const value = SEASONS.findIndex(s => s.key === season);
  const current = SEASONS[value];
  const select = index => selectSeason(SEASONS[index].key);
  const empty = SEASONS.flatMap((s, index) => (withData.has(s.key) ? [] : [index]));
  return (
    <div className="bottom-bar season-bar-phone" role="group" aria-label="Season">
      <button
        type="button"
        className="season-step"
        aria-label="Previous season"
        disabled={value <= 0}
        onClick={() => select(stepSeason(value, -1))}
      >
        <ChevronLeftIcon />
      </button>
      <div className="season-middle">
        <div className="season-current" aria-hidden="true">
          {current?.label}
          {current && !withData.has(current.key) && <span className="season-no-data">no data</span>}
        </div>
        <div className="season-track">
          <div className="rewetting-mark" style={{ left: `${rewettingAt}%` }} title={COPY.rewetting.title} aria-hidden="true" />
          <Slider
            min={0}
            max={SEASONS.length - 1}
            step={1}
            marks
            value={value}
            onChange={(_, index) => select(index)}
            valueLabelDisplay="off"
            getAriaValueText={index => SEASONS[index].label + (withData.has(SEASONS[index].key) ? '' : ', no data')}
            aria-label="Season"
            sx={{ ...sliderSx(value, empty), ...phoneSliderSx }}
          />
        </div>
        <div className="season-notes">
          <span className="season-rewetting" style={{ left: `${rewettingAt}%` }} title={COPY.rewetting.title}>
            {COPY.rewetting.label} {COPY.rewetting.when}
          </span>
          <DataKey className="season-key-phone" />
        </div>
      </div>
      <button
        type="button"
        className="season-step"
        aria-label="Next season"
        disabled={value >= SEASONS.length - 1}
        onClick={() => select(stepSeason(value, 1))}
      >
        <ChevronRightIcon />
      </button>
    </div>
  );
}

// A stop as a ring `size` px across, centred on its place: teal, and the panel's colour inside.
const ringSx = size => ({
  width: size,
  height: size,
  boxSizing: 'border-box',
  borderRadius: '50%',
  backgroundColor: theme.panel,
  border: `2px solid ${theme.accent}`,
  transform: 'translate(-50%, -50%)',
});

// On a phone the stops sit in a 28px band, the thumb a 22px target that a touch can take.
const phoneSliderSx = {
  padding: '13px 0',
  '@media (pointer: coarse)': { padding: '13px 0' },
  '& .MuiSlider-thumb': { width: 22, height: 22, backgroundColor: theme.accent, border: `2px solid ${theme.active}` },
  '& .MuiSlider-mark': ringSx(9),
};

// The framework's slider styling: the track hidden, a teal thumb, every stop a ring (teal, or grey for a
// season without data), the labels white and the selected label light teal and bold; the labels of
// seasons without data dimmed.
function sliderSx(selected, empty) {
  const label = index => `& .MuiSlider-markLabel[data-index="${index}"]`;
  const dimmed = Object.fromEntries(
    empty.flatMap(index => [
      [label(index), { opacity: 0.45, ...(index === selected && { color: theme.accentText, fontWeight: 'bold' }) }],
      [`& .MuiSlider-mark[data-index="${index}"]`, { borderColor: theme.active }],
    ]),
  );
  return {
    flex: 1,
    color: theme.accent,
    '& .MuiSlider-track': { display: 'none' },
    '& .MuiSlider-rail': { backgroundColor: theme.button },
    '& .MuiSlider-thumb': { backgroundColor: theme.accent, border: `2px solid ${theme.active}` },
    '& .MuiSlider-thumb:focus, & .MuiSlider-thumb:active, & .MuiSlider-thumb:hover': { boxShadow: 'none' },
    '& .MuiSlider-mark': ringSx(11),
    '& .MuiSlider-markLabel': { color: theme.white, fontSize: FONT_SIZE.body },
    [label(selected)]: { color: theme.accentText, fontWeight: 'bold' },
    ...dimmed,
  };
}

// Where the re-wetting ended along the bar, in percent: the line between before and after it.
const rewettingAt = (timelineAt(REWETTING.to) / (SEASONS.length - 1)) * 100;

const trackStyle = { position: 'relative', flex: 1, display: 'flex', paddingTop: 16 };
const markStyle = {
  position: 'absolute',
  top: 0,
  bottom: -10,
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  pointerEvents: 'none',
  zIndex: 1,
};
// On the re-wetting label's line, at the bar's corner.
const keyStyle = { position: 'absolute', top: 0, right: -42, fontSize: FONT_SIZE.small, lineHeight: 1.2 };
const lineStyle = { flex: 1, borderLeft: `2px dotted ${theme.accentText}`, opacity: 0.8 };
const markTextStyle = { color: theme.accentText, fontSize: FONT_SIZE.small, lineHeight: 1.2, whiteSpace: 'nowrap' };

const bottomBarStyle = {
  position: 'absolute',
  bottom: '30px',
  left: RAIL_WIDTH + 10,
  right: '50px',
  backgroundColor: theme.panel,
  color: theme.text,
  padding: '10px 56px',
  borderTop: `1px solid ${theme.panelBorder}`,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  zIndex: '1000',
  boxSizing: 'border-box',
  overflow: 'hidden',
  borderRadius: RADIUS.panel,
};
