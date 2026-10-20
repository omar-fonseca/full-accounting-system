import { useEffect, useRef, useState } from 'react';

const MEDIA_BASE = '/media/brand';
const VIDEO_SOURCES = [
  { src: `${MEDIA_BASE}/kore-landing-motion.webm`, type: 'video/webm' },
  { src: `${MEDIA_BASE}/kore-landing-motion.mp4`, type: 'video/mp4' },
];
const POSTER_SRC = `${MEDIA_BASE}/kore-landing-poster.webp`;
const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 720;
// Las fuentes se asignan antes de que la sección entre en pantalla para que el primer frame ya esté listo.
const LOAD_ROOT_MARGIN = '300px 0px';
const PLAY_THRESHOLD = 0.25;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const prefersReducedMotion = () => (
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches
);

const prefersSaveData = () => (
  typeof navigator !== 'undefined' && navigator.connection?.saveData === true
);

function BrandMotionSection() {
  const sectionRef = useRef(null);
  const videoRef = useRef(null);
  const isVisibleRef = useRef(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const motionAllowed = !reducedMotion && !prefersSaveData() && !hasFailed;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const handleChange = (event) => setReducedMotion(event.matches);
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // React no refleja el atributo muted en el DOM; los navegadores lo exigen para permitir autoplay.
    video.muted = true;
    video.defaultMuted = true;
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video || !motionAllowed) {
      video?.pause();
      return undefined;
    }

    const syncPlayback = () => {
      if (isVisibleRef.current && document.visibilityState === 'visible') {
        const playPromise = video.play();
        if (playPromise) playPromise.catch(() => {});
      } else {
        video.pause();
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      isVisibleRef.current = true;
      setShouldLoad(true);
      syncPlayback();
      return undefined;
    }

    const loadObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShouldLoad(true);
        loadObserver.disconnect();
      }
    }, { rootMargin: LOAD_ROOT_MARGIN });

    const playObserver = new IntersectionObserver(([entry]) => {
      isVisibleRef.current = entry.isIntersecting;
      syncPlayback();
    }, { threshold: PLAY_THRESHOLD });

    loadObserver.observe(section);
    playObserver.observe(section);
    document.addEventListener('visibilitychange', syncPlayback);

    return () => {
      loadObserver.disconnect();
      playObserver.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      video.pause();
    };
  }, [motionAllowed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad || !motionAllowed) return;
    // Las <source> se insertan dinámicamente; load() obliga al navegador a reevaluarlas.
    video.load();
    if (isVisibleRef.current && document.visibilityState === 'visible') {
      const playPromise = video.play();
      if (playPromise) playPromise.catch(() => {});
    }
  }, [shouldLoad, motionAllowed]);

  const renderSources = shouldLoad && motionAllowed;

  return (
    <section ref={sectionRef} id="vision" className="home-inicial brand-motion-section" aria-labelledby="brand-motion-title">
      <div className="home-container brand-motion-container">
        <div className="brand-motion-copy">
          <span className="brand-motion-eyebrow">Visión de producto</span>
          <h2 id="brand-motion-title">El núcleo operativo de tu red de estaciones</h2>
          <p>
            KORE Station está pensado para observar, conciliar y dar control sobre la operación
            de estaciones de servicio, sin importar cuántas sedes administres.
          </p>
        </div>

        <figure className="brand-motion-media">
          <div className="brand-motion-frame">
            <video
              ref={videoRef}
              className="brand-motion-video"
              width={VIDEO_WIDTH}
              height={VIDEO_HEIGHT}
              poster={POSTER_SRC}
              preload="none"
              muted
              loop
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              aria-hidden="true"
              tabIndex={-1}
              onError={() => setHasFailed(true)}
            >
              {renderSources && VIDEO_SOURCES.map(({ src, type }, index) => (
                <source
                  key={src}
                  src={src}
                  type={type}
                  onError={index === VIDEO_SOURCES.length - 1 ? () => setHasFailed(true) : undefined}
                />
              ))}
            </video>
          </div>
          <figcaption className="brand-motion-caption">
            Animación conceptual: representa la dirección visual del producto, no funcionalidades disponibles hoy.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export default BrandMotionSection;
