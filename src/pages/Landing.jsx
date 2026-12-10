import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SitePreview, { previewSiteBox } from './SitePreview';
import { prepareWhenIdle } from '../components/site3d/prepareIdle';
import { DEFAULT_BASEMAP_ID } from '../components/maps/basemap';
import ProjectOverlay from './ProjectOverlay';
import { LOGOS } from './partners';
import { COPY } from '../copy';
import { animates, flyIntoMap, prefersReducedMotion } from './expand';
import { usePhone } from '../utils/phone';
import { FOOTAGE_SEASONS, winterShare } from './footage';
import './Landing.css';
import backgroundVideo from '../assets/balmoos.mp4';
import backgroundPoster from '../assets/balmoos.jpg';

/**
 * The looping drone lidar footage of the site behind the page, turning from summer to winter and back, as
 * H.264, which every browser plays, and its first frame as a still that shows until it plays. Both
 * are bundled, so each change of either gets a new name and no browser keeps a stale copy. When the
 * video fails to load, the still stays.
 */
export const BACKGROUND_VIDEO = backgroundVideo;
export const BACKGROUND_POSTER = backgroundPoster;

/**
 * The background footage and its play state. The page opens on the still, and the video starts
 * downloading only once the rest of the page has loaded, then plays muted on a loop, unless the
 * visitor asks for reduced motion: then the still stays, and nothing downloads until they play it.
 * The button beside the credit pauses or plays it, as motion that runs on its own needs.
 */
function useBackgroundVideo() {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  // Set once the video plays with frames to spare, when it fades in over the still.
  const [shown, setShown] = useState(false);
  // Whether the footage shows winter: past the middle of a dissolve into it, read as it plays.
  const [winter, setWinter] = useState(false);

  // React sets `muted` as a property after the element exists, which some browsers do not count
  // for autoplay, so the video is muted and started here.
  const play = () => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.play?.()?.catch(() => {});
  };

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    if (document.readyState === 'complete') {
      play();
      return undefined;
    }
    window.addEventListener('load', play, { once: true });
    return () => window.removeEventListener('load', play);
  }, []);

  const toggle = () => (ref.current?.paused ? play() : ref.current?.pause());

  const element = (
    <div className={`landing-background${shown ? ' landing-background-shown' : ''}`} aria-hidden="true">
      <div className="landing-background-still" style={{ backgroundImage: `url(${BACKGROUND_POSTER})` }} />
      {!failed && (
        <video
          ref={ref}
          src={BACKGROUND_VIDEO}
          poster={BACKGROUND_POSTER}
          muted
          loop
          playsInline
          preload="none"
          onPlay={() => setPlaying(true)}
          onPlaying={() => setShown(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={event => setWinter(winterShare(event.currentTarget.currentTime) >= 0.5)}
          onError={() => setFailed(true)}
        />
      )}
      <div className="landing-background-shade" />
    </div>
  );
  return { element, failed, playing, toggle, winter };
}

export default function Landing() {
  // The 3D view is prepared in idle time once the page has loaded, so the map opens into it at once.
  useEffect(() => prepareWhenIdle(DEFAULT_BASEMAP_ID), []);

  const navigate = useNavigate();
  const phone = usePhone();
  const video = useBackgroundVideo();
  // The about card's box as it was clicked, which the overlay grows out of; null while closed.
  const [aboutFrom, setAboutFrom] = useState(null);
  const closeAbout = useCallback(() => setAboutFrom(null), []);

  // A plain click opens the map under the card, which flies onto the site where the map frames it
  // and fades into the map once that has drawn; a click that opens a new tab or window follows the
  // link at once.
  const openMap = event => {
    const card = event.currentTarget;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!animates(card)) return;
    event.preventDefault();
    flyIntoMap(card, previewSiteBox(card), () => navigate('/map'));
  };

  return (
    <>
      {video.element}
      <div className="landing-page">
        <header className="landing-header">
          <span className="landing-brand">RewetFlux</span>
          <h1 className="landing-title">
            {COPY.title.map(line => (
              <span key={line}>{line}</span>
            ))}
          </h1>
          <p className="landing-subtitle">{COPY.subtitle}</p>
        </header>

        <main className="landing-main">
          <div className="landing-row">
            <Link to="/map" className="landing-card landing-card-map" onClick={openMap}>
              <div className="landing-card-media">
                <SitePreview />
              </div>
              <h2 className="landing-card-title">{COPY.mapCard.title}</h2>
            </Link>

            <button
              type="button"
              className={`landing-card landing-card-about${aboutFrom ? ' landing-card-open' : ''}`}
              onClick={event => setAboutFrom(event.currentTarget.getBoundingClientRect())}
              aria-haspopup="dialog"
            >
              <div className="landing-card-media landing-card-about-media">
                <p className="landing-card-about-text">{COPY.aboutCard.summary}</p>
              </div>
              <h2 className="landing-card-title">{COPY.aboutCard.title}</h2>
              {/* On a phone the card shows the start of the summary, and says the rest is a tap away. */}
              {phone && (
                <span className="landing-card-more" aria-hidden="true">
                  More
                  <ChevronRightIcon />
                </span>
              )}
            </button>
          </div>
        </main>

        <footer className="landing-footer">
          <div className="landing-footer-start">
            {!video.failed && (
              <button
                type="button"
                className="landing-video-toggle"
                onClick={video.toggle}
                aria-label={video.playing ? 'Pause the background video' : 'Play the background video'}
              >
                {video.playing ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
              </button>
            )}
            {/* The season the footage shows, over the credit for it. */}
            <p className="landing-credit">
              <span className={`landing-footage-season${video.winter ? ' landing-footage-season-winter' : ''}`}>
                <span className="landing-footage-summer">{FOOTAGE_SEASONS.summer}</span>
                <span className="landing-footage-winter">{FOOTAGE_SEASONS.winter}</span>
              </span>
              <span>Drone lidar of the site</span>
            </p>
          </div>
          <div className="landing-logos">
            {LOGOS.map(f => (
              <a key={f.alt} href={f.href} target="_blank" rel="noopener noreferrer">
                <img src={f.src} alt={f.alt} style={f.scale ? { '--logo-scale': f.scale } : undefined} />
              </a>
            ))}
          </div>
        </footer>
      </div>
      {aboutFrom && <ProjectOverlay from={aboutFrom} onClose={closeAbout} />}
    </>
  );
}
