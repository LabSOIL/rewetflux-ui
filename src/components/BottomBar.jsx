import Slider from '@mui/material/Slider';
import { useSelection } from '../contexts/SelectionContext';
import { SEASONS } from '../utils/seasons';
import { FONT_SIZE, RADIUS, RAIL_WIDTH, theme } from '../theme';

// One stop per season, evenly spaced, as the data holds one value per season; a season with no
// reading of the variable shown is dimmed and says so.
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
  if (!hasSeasonBar(variable)) return null;

  const value = SEASONS.findIndex(s => s.key === season);
  const handleChange = (_, index) => selectSeason(SEASONS[index].key);

  return (
    <div className="bottom-bar" style={bottomBarStyle} role="group" aria-label="Season">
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
  );
}

// The framework's slider styling: the track hidden, a teal thumb, every stop a teal mark,
// the labels white and the selected label light teal and bold; the stops of seasons without data dimmed.
function sliderSx(selected, empty) {
  const label = index => `& .MuiSlider-markLabel[data-index="${index}"]`;
  const dimmed = Object.fromEntries(
    empty.flatMap(index => [
      [label(index), { opacity: 0.45, ...(index === selected && { color: theme.accentText, fontWeight: 'bold' }) }],
      [`& .MuiSlider-mark[data-index="${index}"]`, { opacity: 0.45 }],
    ]),
  );
  return {
    flex: 1,
    color: theme.accent,
    '& .MuiSlider-track': { display: 'none' },
    '& .MuiSlider-rail': { backgroundColor: theme.button },
    '& .MuiSlider-thumb': { backgroundColor: theme.accent, border: `2px solid ${theme.active}` },
    '& .MuiSlider-thumb:focus, & .MuiSlider-thumb:active, & .MuiSlider-thumb:hover': { boxShadow: 'none' },
    '& .MuiSlider-mark': { backgroundColor: theme.accent },
    '& .MuiSlider-markLabel': { color: theme.white, fontSize: FONT_SIZE.body },
    [label(selected)]: { color: theme.accentText, fontWeight: 'bold' },
    ...dimmed,
  };
}

const bottomBarStyle = {
  position: 'absolute',
  bottom: '30px',
  left: RAIL_WIDTH + 10,
  right: '50px',
  backgroundColor: theme.panel,
  color: theme.text,
  padding: '10px 40px',
  borderTop: `1px solid ${theme.panelBorder}`,
  display: 'flex',
  justifyContent: 'center',
  zIndex: '1000',
  boxSizing: 'border-box',
  overflow: 'hidden',
  borderRadius: RADIUS.panel,
};
