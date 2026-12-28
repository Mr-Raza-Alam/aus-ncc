import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import galleryApi from '../../gallery/services/galleryApi';
import './CadetFieldGuideView.css';

const DRESS_SLOTS = [
  { key: 'tracksuit', label: 'Tracksuit', sub: 'PT, games & Drill' },
  { key: 'khaki', label: 'Khaki Parade', sub: 'Weekly parade & drill' },
  { key: 'ceremonial', label: 'Ceremonial', sub: 'Republic Day, Independence Day & GOH' },
];

const GROOMING_STANDARDS = {
  SD: [
    'Short, tapered haircut clear of ears and collar; neat sideburns.',
    'Clean-shaven before every parade (neat trimmed moustache permitted).',
    'Short, clean nails; no rings, bracelets, or chains.',
    'Simple dark-strap wristwatch only.',
    'Cleanly pressed uniform with belt aligned to the shirt button line (gig line).',
    'Carry your NCC ID card and water bottle to every parade.',
  ],
  SW: [
    'Hair tied in a low, tight bun wrapped cleanly in a black hair net (no loose hair on collar).',
    'Minimal or no makeup; no bright nail polish; nails trimmed and clean.',
    'No dangling earrings, necklaces, bangles, or rings.',
    'Beret secured firmly with plain black pins so it stays level during drill.',
    'Simple dark-strap wristwatch only; cleanly pressed uniform with straight gig line.',
    'Carry your NCC ID card and water bottle to every parade.',
  ],
};

const SUB_TABS = [
  { key: 'dress', label: 'Dress' },
  { key: 'pt', label: 'PT' },
  { key: 'drill', label: 'Drill' },
  { key: 'sports', label: 'Sports' },
  { key: 'weapons', label: 'Weapons' },
  { key: 'videos', label: 'Videos' },
];

const VIDEO_CATEGORIES = [
  'All',
  'Dress',
  'PT',
  'Drill',
  'Sports',
  'Weapons',
  'SSB',
  'YEP',
  'B-Cert',
  'C-Cert',
];

const SECTION_BLUEPRINTS = {
  dress: {
    title: 'Uniform & Turnout Guide',
    summary: 'Head-to-toe dressing standards for SD & SW cadets.',
    items: [
      'NCC Tracksuit — authorized wear & fit',
      'Parade Uniform (Army Wing) — labeled parts from beret to DMS boots',
      'Ceremonial Dress — belt, lanyard, hackle, badges & accessories',
      'How-to Video Links — ironing, beret setting & SW/SD dressing tips',
    ],
  },
  pt: {
    title: 'Physical Training (PT)',
    summary: 'Core daily fitness routine, form checkpoints, and running benchmarks.',
    items: [
      'Warm-up, stretching & cool-down sequence',
      'Push-ups, sit-ups, chin-ups & shuttle run targets',
      'Running pace guidance — 1.6 km & 2.4 km',
      'Hydration, recovery & injury-prevention notes',
    ],
  },
  drill: {
    title: 'Drill Reference',
    summary: 'Words of command, posture standards, and national-level drill benchmarks (incl. RDC, TSC & AAC).',
    items: [
      'Drill with Body — Savdhan, Vishram, turns, saluting & marching',
      'Drill with Cane — carrying position, salute & commands',
      'Drill with Rifle — Bagal Shastra, Baju Shastra & Salami Shastra',
      'Guard of Honour (GOH) — formation, strength & ceremonial sequence',
      'RDC, TSC & Army Attachment Camp (AAC) — benchmark drill & camp discipline videos',
    ],
  },
  sports: {
    title: 'Sports',
    summary: 'Unit and Army sports that build stamina, teamwork, and grit.',
    items: [
      'Football & Volleyball — basic fitness and team play',
      'Tug-of-War & Cross-Country — endurance and collective unity',
      'Track & Field — athletics events commonly held in camps',
    ],
  },
  weapons: {
    title: 'Weapons Training Guide',
    summary: 'Visual reference for B & C Certificate practical examinations.',
    items: [
      '.22 Deluxe Rifle & .22 Sporting / No. II Mk IV — exploded parts & stripping sequence',
      '7.62mm SLR (Self-Loading Rifle) — major parts & key specifications',
      '5.56mm INSAS — key components, safety & basic handling',
    ],
  },
};

export default function CadetFieldGuideView() {
  const { user } = useAuth();
  const cadetWing = user?.gender === 'SW' || user?.unit === '62AB' ? 'SW' : 'SD';

  const [subTab, setSubTab] = useState('dress');
  const [dressItems, setDressItems] = useState([]);
  const [dressLoading, setDressLoading] = useState(false);
  const [dressError, setDressError] = useState('');
  const [zoomPoster, setZoomPoster] = useState(null);

  const [videoFilter, setVideoFilter] = useState('All');
  const [allVideos, setAllVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videosError, setVideosError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (subTab !== 'dress') return;
    let cancelled = false;
    setDressLoading(true);
    setDressError('');
    galleryApi
      .listDressGuide()
      .then((list) => {
        if (!cancelled) setDressItems(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setDressError(err.response?.data?.message || 'Failed to load dress guide.');
        }
      })
      .finally(() => {
        if (!cancelled) setDressLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab]);

  useEffect(() => {
    if (subTab !== 'videos') return;
    let cancelled = false;
    setVideosLoading(true);
    setVideosError('');
    galleryApi
      .listTrainingVideos('All')
      .then((list) => {
        if (!cancelled) setAllVideos(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setVideosError(err.response?.data?.message || 'Failed to load training videos.');
        }
      })
      .finally(() => {
        if (!cancelled) setVideosLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab]);

  // 1 clean representative card per category in "All" view
  const categoryCards = useMemo(() => {
    const order = VIDEO_CATEGORIES.filter((c) => c !== 'All');
    const seen = new Map();
    allVideos.forEach((v) => {
      if (!seen.has(v.category)) {
        seen.set(v.category, { ...v, totalInCategory: 1 });
      } else {
        seen.get(v.category).totalInCategory += 1;
      }
    });
    return order.filter((cat) => seen.has(cat)).map((cat) => seen.get(cat));
  }, [allVideos]);

  // Videos for currently selected category (when watching inside large player)
  const categoryVideos = useMemo(() => {
    if (videoFilter === 'All') return [];
    return allVideos.filter((v) => v.category === videoFilter);
  }, [allVideos, videoFilter]);

  const handleSelectCategory = (cat) => {
    setVideoFilter(cat);
    setActiveIndex(0);
  };

  const activeVideo =
    categoryVideos.length > 0
      ? categoryVideos[Math.min(activeIndex, categoryVideos.length - 1)]
      : null;

  const blueprint = SECTION_BLUEPRINTS[subTab];

  return (
    <div className="cfg-wrap">
      <div className="cfg-subtabs" role="tablist" aria-label="Field Guide sections">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={subTab === t.key}
            className={`cfg-subtab-btn ${subTab === t.key ? 'active' : ''}`}
            onClick={() => setSubTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'dress' ? (
        <section className="cfg-panel">
          <div className="cfg-panel-head">
            <div>
              <h3>Uniform &amp; Turnout ({cadetWing})</h3>
              <p>Tap any poster to zoom in and read all labels clearly.</p>
            </div>
            <button
              type="button"
              className="cfg-back-btn"
              onClick={() => {
                setSubTab('videos');
                handleSelectCategory('Dress');
              }}
            >
              Watch Dress Videos →
            </button>
          </div>

          {dressError && <div className="cfg-dress-error">{dressError}</div>}

          {dressLoading ? (
            <div className="cfg-empty-state">
              <p>Loading {cadetWing} dress guide…</p>
            </div>
          ) : (
            <div className="cfg-dress-grid">
              {DRESS_SLOTS.map((slot) => {
                const found = dressItems.find((item) => item.dressType === slot.key);
                return (
                  <div key={slot.key} className="cfg-dress-card">
                    <div className="cfg-dress-card-head">
                      <strong>{slot.label}</strong>
                      <span>{slot.sub}</span>
                    </div>
                    {found ? (
                      <button
                        type="button"
                        className="cfg-dress-img-btn"
                        onClick={() => setZoomPoster({ url: found.fileUrl, title: `${cadetWing} ${slot.label}` })}
                        title="Tap to zoom"
                      >
                        <img src={found.fileUrl} alt={`${cadetWing} ${slot.label}`} loading="lazy" />
                      </button>
                    ) : (
                      <div className="cfg-dress-placeholder">Poster coming soon</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Single crisp point-wise Grooming & Turnout Standards */}
          <div className="cfg-dress-info-single">
            <h4>Grooming &amp; Turnout Standards</h4>
            <ul className="cfg-dress-list">
              {GROOMING_STANDARDS[cadetWing].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          {zoomPoster && (
            <div className="cfg-lightbox-backdrop" onClick={() => setZoomPoster(null)}>
              <div className="cfg-lightbox-card" onClick={(e) => e.stopPropagation()}>
                <div className="cfg-lightbox-head">
                  <strong>{zoomPoster.title}</strong>
                  <div className="cfg-lightbox-actions">
                    <a
                      href={zoomPoster.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cfg-yt-fallback"
                    >
                      Open Full Image →
                    </a>
                    <button
                      type="button"
                      className="cfg-lightbox-close"
                      aria-label="Close"
                      onClick={() => setZoomPoster(null)}
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div className="cfg-lightbox-body">
                  <img src={zoomPoster.url} alt={zoomPoster.title} />
                </div>
              </div>
            </div>
          )}
        </section>
      ) : subTab === 'videos' ? (
        <section className="cfg-panel">
          <div className="cfg-panel-head">
            <div className="cfg-head-left">
              {videoFilter !== 'All' ? (
                <button
                  type="button"
                  className="cfg-back-btn"
                  onClick={() => handleSelectCategory('All')}
                >
                  ← Back to All
                </button>
              ) : (
                <div>
                  <h3>Videos</h3>
                  <p>Select any category to watch curated NCC training videos.</p>
                </div>
              )}
            </div>

            <div className="cfg-filter-select-wrap">
              <label htmlFor="cfg-video-category" className="cfg-filter-label">
                Category
              </label>
              <select
                id="cfg-video-category"
                className="cfg-filter-select"
                value={videoFilter}
                onChange={(e) => handleSelectCategory(e.target.value)}
              >
                {VIDEO_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {videosLoading ? (
            <div className="cfg-empty-state">
              <p>Loading curated videos…</p>
            </div>
          ) : videosError ? (
            <div className="cfg-empty-state">
              <p style={{ color: '#dc2626' }}>{videosError}</p>
            </div>
          ) : videoFilter === 'All' ? (
            categoryCards.length === 0 ? (
              <div className="cfg-empty-state">
                <h4>No videos uploaded yet</h4>
                <p>
                  Admin can add up to 8 verified YouTube links per category (including{' '}
                  <strong>B-Cert</strong> and <strong>C-Cert</strong> exam prep) from{' '}
                  <strong>Gallery → Training Videos</strong>.
                </p>
              </div>
            ) : (
              <div className="cfg-video-grid">
                {categoryCards.map((card) => (
                  <button
                    key={card.category}
                    type="button"
                    className="cfg-video-card"
                    onClick={() => handleSelectCategory(card.category)}
                  >
                    <div className="cfg-video-frame">
                      <img
                        src={`https://i.ytimg.com/vi/${card.videoId}/hqdefault.jpg`}
                        alt={card.category}
                        loading="lazy"
                      />
                      <span className="cfg-play-btn" aria-hidden="true">
                        ▶
                      </span>
                    </div>
                    <div className="cfg-video-title-bar">
                      <span>{card.category}</span>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : !activeVideo ? (
            <div className="cfg-empty-state">
              <h4>No {videoFilter} videos added yet</h4>
              <p>
                Admin can add up to 8 verified YouTube links for <strong>{videoFilter}</strong> from{' '}
                <strong>Gallery → Training Videos</strong>.
              </p>
            </div>
          ) : (
            <div className="cfg-player-wrap">
              <div className="cfg-large-frame">
                <iframe
                  key={activeVideo.videoId}
                  src={`https://www.youtube-nocookie.com/embed/${activeVideo.videoId}`}
                  title={activeVideo.category}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <div className="cfg-player-bar">
                <strong className="cfg-player-cat">{activeVideo.category}</strong>

                {categoryVideos.length > 1 && (
                  <div className="cfg-player-nav">
                    <button
                      type="button"
                      className="cfg-nav-btn"
                      disabled={activeIndex === 0}
                      onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    >
                      ← Prev
                    </button>
                    <span className="cfg-player-count">
                      {activeIndex + 1} / {categoryVideos.length}
                    </span>
                    <button
                      type="button"
                      className="cfg-nav-btn"
                      disabled={activeIndex >= categoryVideos.length - 1}
                      onClick={() =>
                        setActiveIndex((i) => Math.min(categoryVideos.length - 1, i + 1))
                      }
                    >
                      Next →
                    </button>
                  </div>
                )}

                <a
                  href={`https://www.youtube.com/watch?v=${activeVideo.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cfg-yt-fallback"
                >
                  Open on YouTube →
                </a>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="cfg-panel">
          <div className="cfg-panel-head">
            <div>
              <h3>{blueprint.title}</h3>
              <p>{blueprint.summary}</p>
            </div>
            <span className="cfg-stage-pill">Content Pending Review</span>
          </div>

          <div className="cfg-empty-state">
            <h4>Planned topics for this section</h4>
            <ul className="cfg-plan-list">
              {blueprint.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="cfg-note-text">
              Verified diagrams, uniform photos, and links will be added in Phase 2 after review.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
