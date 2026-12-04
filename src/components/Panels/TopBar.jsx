import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import ViewInArOutlinedIcon from '@mui/icons-material/ViewInArOutlined';
import Slider from '@mui/material/Slider';
import ChoicePanel from './Choice';
import InfoPanel from './Info';
import { theme } from '../../theme';
import { optionLabel } from '../../utils/selection';

const spacingSx = {
  color: theme.accent,
  '& .MuiSlider-thumb:hover, & .MuiSlider-thumb.Mui-focusVisible': { boxShadow: 'none' },
};

/** One button of the bar: its icon, its name, and under the name what it is set to. */
function BarButton({ icon, name, value, active, className = '', ...props }) {
  return (
    <button type="button" className={`top-bar-button ${className}${active ? ' active' : ''}`} {...props}>
      {icon}
      <span className="top-bar-name">{name}</span>
      <span className="top-bar-value">{value}</span>
    </button>
  );
}

/**
 * The rail's controls as one bar across the top of a phone screen: Variable, 3D layers, the
 * chamber setting or depth, and Info, each showing what it is set to. Each opens its choices as a
 * sheet below the bar; the depth's sheet also holds the 3D layers' spacing while they show.
 */
export default function TopBar({
  variable,
  variableLabel,
  option,
  options,
  choices,
  view,
  variables,
  activePanel,
  onPanel,
  onClose,
  selectVariable,
  selectOption,
  hasTimeline,
}) {
  const layers3D = view != null && view.layers;
  const slotName = options.kind === 'setting' ? 'Chamber' : 'Depth';
  return (
    <div className="top-bar" role="toolbar" aria-label="Map controls">
      <BarButton
        {...variables.triggerProps}
        icon={<LayersOutlinedIcon />}
        name="Variable"
        value={variableLabel || 'Choose'}
        active={variables.open}
      />
      {view && variable != null && (
        <BarButton
          icon={<ViewInArOutlinedIcon />}
          name="3D layers"
          value={layers3D ? 'On' : 'Off'}
          active={layers3D}
          aria-pressed={layers3D}
          onClick={() => {
            variables.close();
            onClose();
            view.toggleLayers();
          }}
        />
      )}
      {options.values.length > 0 && (
        <BarButton
          icon={<TuneOutlinedIcon />}
          name={slotName}
          value={option == null ? '' : optionLabel(options.kind, option)}
          active={activePanel === 'setting'}
          aria-expanded={activePanel === 'setting'}
          aria-haspopup="dialog"
          onClick={() => onPanel('setting')}
        />
      )}
      <BarButton
        icon={<InfoOutlinedIcon />}
        name="Info"
        value=""
        className="top-bar-info"
        active={activePanel === 'info'}
        aria-label="Info"
        onClick={() => onPanel('info')}
      />

      {(variables.open || activePanel != null) && (
        // Under an open sheet: a tap beside it closes it rather than reaching the map.
        <div
          className="top-bar-scrim"
          aria-hidden="true"
          onClick={() => {
            variables.close();
            onClose();
          }}
        />
      )}
      {variables.open && (
        <ChoicePanel
          title="Variable"
          choices={choices}
          selected={variable}
          onSelect={selectVariable}
          onClose={variables.close}
          popupProps={variables.popupProps}
        />
      )}
      {activePanel === 'setting' && options.values.length > 0 && (
        <ChoicePanel
          title={slotName}
          choices={options.values.map(value => ({ value, label: optionLabel(options.kind, value) }))}
          selected={option}
          onSelect={selectOption}
          onClose={onClose}
        >
          {layers3D && options.kind === 'depth' && (
            // How far apart the 3D slices hang, as the rail's vertical slider sets it.
            <div className="top-bar-spacing">
              <span className="slot-label">Layer spacing</span>
              <Slider
                min={2}
                max={60}
                value={view.layerSpacing}
                onChange={(_, value) => view.setLayerSpacing(value)}
                aria-label="Layer spacing"
                getAriaValueText={value => `${value * 10} times`}
                sx={spacingSx}
              />
              <span className="current-selection">×{view.layerSpacing * 10}</span>
            </div>
          )}
        </ChoicePanel>
      )}
      {activePanel === 'info' && <InfoPanel onClose={onClose} hasTimeline={hasTimeline} />}
    </div>
  );
}
