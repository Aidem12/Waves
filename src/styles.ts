// The look: dark, rounded and blurred, close to Apple Music. Steam adds "wv-focused" to the focused item.
export const ACCENT = "#fa2d48";

export const CSS = `
.wv-root { position: relative; height: 100%; overflow: hidden; overflow: clip; background: #0b0b0d; color: #fff;
  font-family: "SF Pro Display", "SF Pro Text", -apple-system, "Helvetica Neue", "Motiva Sans", Arial, sans-serif;
  -webkit-font-smoothing: antialiased; }
.wv-scroll { position: absolute; inset: 40px 0 0 0; overflow-y: auto; padding: 18px 40px 24px; box-sizing: border-box;
  scroll-padding: 24px 0 96px; scroll-behavior: smooth; }
.wv-fade { animation: wv-fade-in .45s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes wv-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.wv-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wv-sub { color: rgba(235, 235, 245, .6); }
.wv-dim { color: rgba(235, 235, 245, .38); }
.wv-accent { color: ${ACCENT}; }

.wv-header { display: flex; flex-direction: column; gap: 14px; margin-bottom: 18px; }
.wv-header-row { display: flex; align-items: center; gap: 10px; min-height: 40px; }
.wv-header-row .wv-segments { margin-right: auto; }
.wv-large-title { font-size: 34px; font-weight: 800; letter-spacing: -.4px; margin-right: auto; }
.wv-pill { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 36px;
  padding: 0 16px; border-radius: 18px; background: rgba(118, 118, 128, .24); color: #fff; font-size: 15px;
  font-weight: 600; white-space: nowrap; transition: background .15s, transform .15s; box-sizing: border-box; }
.wv-spin { animation: wv-spin 1s linear infinite; }
@keyframes wv-spin { to { transform: rotate(360deg); } }
.wv-pill.wv-on { background: #fff; color: #000; }
.wv-pill.wv-focused { box-shadow: 0 0 0 3px #fff; transform: scale(1.04); }
.wv-pill.wv-red { color: ${ACCENT}; height: 44px; border-radius: 12px; min-width: 150px; font-size: 16px; }
.wv-segments { position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: 1fr; padding: 2px;
  border-radius: 10px; background: rgba(118, 118, 128, .24); }
.wv-seg-thumb { position: absolute; top: 2px; bottom: 2px; left: 2px; width: calc((100% - 4px) / 3); border-radius: 8px;
  background: rgba(255, 255, 255, .28); box-shadow: 0 3px 8px rgba(0, 0, 0, .25);
  transition: transform .42s cubic-bezier(.3, 1.3, .45, 1); }
.wv-segment { position: relative; height: 32px; padding: 0 18px; border-radius: 8px; display: flex; align-items: center;
  justify-content: center; font-size: 14px; font-weight: 600; color: rgba(255, 255, 255, .7); transition: color .25s; }
.wv-segment.wv-on { color: #fff; }
.wv-segment.wv-focused { box-shadow: 0 0 0 2px #fff; }
.wv-note { padding: 14px 16px; border-radius: 12px; background: rgba(255, 255, 255, .07); margin: 8px 0 16px;
  font-size: 15px; line-height: 1.4; }

.wv-art { position: relative; flex: none; overflow: hidden; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #48484a, #1c1c1e); color: rgba(255, 255, 255, .4); }
.wv-layer { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity .7s ease; }
.wv-layer.wv-in { opacity: 1; }
.wv-art img { width: 100%; height: 100%; object-fit: cover; display: block; }

.wv-grid { display: flex; flex-direction: column; gap: 6px; }
.wv-grid-row { display: flex; gap: 14px; }
.wv-tile { width: 172px; padding: 8px; border-radius: 14px; box-sizing: border-box; transition: background .15s, transform .15s; }
.wv-tile .wv-art { box-shadow: 0 8px 20px rgba(0, 0, 0, .45); }
.wv-tile.wv-focused { background: rgba(255, 255, 255, .1); transform: scale(1.04); }
.wv-tile.wv-focused .wv-art { box-shadow: 0 0 0 3px #fff, 0 10px 26px rgba(0, 0, 0, .55); }
.wv-fav-art { background: linear-gradient(135deg, #ff5e7e, #fa2d48 55%, #b3123a); color: #fff; }
.wv-new-art { background: rgba(255, 255, 255, .08); color: rgba(255, 255, 255, .7);
  border: 2px dashed rgba(255, 255, 255, .22); box-sizing: border-box; }
.wv-pill.wv-off { opacity: .45; }
.wv-pill.wv-more { width: 44px; height: 44px; padding: 0; border-radius: 22px; color: ${ACCENT}; font-size: 20px; }
.wv-tile-title { font-size: 14px; font-weight: 600; margin-top: 9px; }
.wv-tile-sub { font-size: 13px; margin-top: 2px; }

.wv-list { display: flex; flex-direction: column; }
.wv-row { display: flex; align-items: center; gap: 14px; min-height: 54px; padding: 4px 14px; border-radius: 10px;
  box-sizing: border-box; }
.wv-row-line { height: 1px; background: rgba(255, 255, 255, .07); margin-left: 54px; }
.wv-row.wv-focused { background: rgba(255, 255, 255, .13); }
.wv-row.wv-current .wv-row-title { color: ${ACCENT}; }
.wv-num { width: 26px; flex: none; text-align: right; font-variant-numeric: tabular-nums; color: rgba(235, 235, 245, .45); }
.wv-row-main { flex: 1; min-width: 0; }
.wv-row-title { font-size: 16px; transition: color .3s; }
.wv-row-sub { font-size: 13px; margin-top: 2px; }
.wv-row-time { flex: none; font-size: 14px; font-variant-numeric: tabular-nums; color: rgba(235, 235, 245, .45); }

.wv-eq { animation: wv-fade-in .35s ease both; display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; width: 17px; }
.wv-eq i { width: 3px; height: 30%; border-radius: 1px; background: ${ACCENT}; animation: wv-eq 1s ease-in-out infinite; }
.wv-eq i:nth-child(2) { animation-delay: -.35s; }
.wv-eq i:nth-child(3) { animation-delay: -.7s; }
.wv-eq i:nth-child(4) { animation-delay: -.2s; }
.wv-eq.wv-paused i { animation-play-state: paused; }
@keyframes wv-eq { 0%, 100% { height: 25%; } 50% { height: 100%; } }

.wv-back-row { margin: -6px 0 4px -8px; }
.wv-back { display: inline-flex; align-items: center; gap: 2px; max-width: 360px; height: 36px; padding: 0 12px 0 4px;
  border-radius: 10px; color: ${ACCENT}; font-size: 17px; font-weight: 600; transition: background .15s; }
.wv-back.wv-focused { background: rgba(255, 255, 255, .1); }
/* The back button comes in after the page, its chevron leading; focused, the chevron leans back. */
@keyframes wv-back-in { from { opacity: 0; transform: translateX(22px); } to { opacity: 1; transform: none; } }
@keyframes wv-chevron-in { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
.wv-back-row { animation: wv-back-in .5s .12s cubic-bezier(.2, .8, .2, 1) backwards; }
.wv-back svg { flex: none; animation: wv-chevron-in .55s .2s cubic-bezier(.3, 1.4, .5, 1) backwards;
  transition: transform .3s cubic-bezier(.3, 1.4, .5, 1); }
.wv-back span { transition: transform .3s cubic-bezier(.2, .8, .2, 1); }
.wv-back.wv-focused svg { transform: translateX(-5px); }
.wv-back.wv-focused span { transform: translateX(-2px); }

/* Album and playlist pages while scrolling (variables set by useCollapse). */
.wv-album-head > :first-child { transform-origin: 0% 0%;
  transform: translateY(calc(var(--wv-collapse, 0) * 56px)) scale(calc(1 - var(--wv-collapse, 0) * .42));
  opacity: calc(1 - var(--wv-collapse, 0) * .75); will-change: transform, opacity; }
.wv-album-head > :last-child { transform: translateY(calc(var(--wv-collapse, 0) * 34px));
  opacity: calc(1 - var(--wv-collapse, 0) * .45); }
.wv-compact { position: sticky; top: -18px; height: 0; z-index: 5; margin: 0 -40px; pointer-events: none; }
.wv-compact-inner { position: absolute; left: 0; right: 0; top: 0; height: 54px; display: flex; align-items: center;
  gap: 12px; padding: 0 40px; box-sizing: border-box; font-size: 17px; font-weight: 700;
  background: rgba(22, 22, 24, .72); backdrop-filter: blur(26px) saturate(1.8);
  box-shadow: 0 1px 0 rgba(255, 255, 255, .06), 0 8px 24px rgba(0, 0, 0, .3);
  opacity: var(--wv-bar, 0); transform: translateY(calc((1 - var(--wv-bar, 0)) * -12px)); }
.wv-compact-inner .wv-art { box-shadow: 0 4px 10px rgba(0, 0, 0, .4); }

/* Quick Access links: the icon lifts when focused. */
.wv-qam-link svg { transition: transform .3s cubic-bezier(.3, 1.4, .5, 1); }
.wv-qam-link.wv-focused svg { transform: translateY(-2px) scale(1.15); }
.wv-album-head { display: flex; gap: 28px; align-items: flex-end; margin: 6px 0 22px; }
.wv-album-head .wv-art { box-shadow: 0 14px 34px rgba(0, 0, 0, .55); }
.wv-album-title { font-size: 30px; font-weight: 800; letter-spacing: -.3px; line-height: 1.15; }
.wv-album-artist { font-size: 22px; font-weight: 500; margin-top: 4px; }
.wv-album-meta { font-size: 14px; margin-top: 6px; text-transform: uppercase; letter-spacing: .4px; font-weight: 600; }
.wv-album-buttons { display: flex; gap: 14px; margin-top: 18px; }
.wv-footer { font-size: 14px; margin: 16px 14px 8px; }

.wv-mini { animation: wv-rise .5s .15s cubic-bezier(.2, .8, .2, 1) backwards; position: sticky; bottom: 12px; margin-top: 26px; display: flex; align-items: center; gap: 12px;
  padding: 8px 12px 8px 8px; border-radius: 16px; background: rgba(40, 40, 42, .8);
  backdrop-filter: blur(30px) saturate(1.8); box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
.wv-mini.wv-focused, .wv-mini .wv-focused { box-shadow: 0 0 0 2px #fff; }
.wv-mini-main { flex: 1; min-width: 0; }

.wv-bg { position: absolute; inset: -140px; background-size: cover; background-position: center;
  filter: blur(80px) saturate(1.8) brightness(.6); transform: scale(1.15); opacity: 0; transition: opacity 1.1s ease; }
.wv-bg.wv-in { opacity: 1; }
.wv-bg.wv-empty { background: radial-gradient(circle at 30% 30%, #5b2a3a, #1c1c1e 70%); filter: none; transform: none; }
.wv-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, .1), rgba(0, 0, 0, .45)); }
.wv-np { position: absolute; inset: 44px 0 0 0; overflow: hidden; overflow: clip; display: flex; justify-content: center; gap: 56px;
  padding: 18px 48px 16px; box-sizing: border-box; }
.wv-np-left { width: 380px; flex: none; display: flex; flex-direction: column; justify-content: center;
  min-height: 0; padding: 6px 0; box-sizing: border-box; }
.wv-np-cover { align-self: center; border-radius: 12px; box-shadow: 0 22px 50px rgba(0, 0, 0, .55);
  transition: transform .45s cubic-bezier(.2, .9, .3, 1.2); }
.wv-np-cover.wv-paused { transform: scale(.86); }
.wv-np-title { font-size: 22px; font-weight: 700; margin-top: 22px; }
.wv-np-artist { font-size: 19px; color: rgba(255, 255, 255, .62); margin-top: 2px; }
.wv-bar { padding: 12px 0 0; border-radius: 8px; }
.wv-bar-track { height: 6px; border-radius: 3px; background: rgba(255, 255, 255, .22); overflow: hidden; transition: height .15s; }
.wv-bar-fill { height: 100%; background: rgba(255, 255, 255, .72); border-radius: 3px; transition: width .3s linear, background .15s; }
.wv-bar.wv-focused .wv-bar-track { height: 10px; }
.wv-bar.wv-focused .wv-bar-fill { background: #fff; }
.wv-times { display: flex; justify-content: space-between; font-size: 12px; margin-top: 7px;
  color: rgba(255, 255, 255, .55); font-variant-numeric: tabular-nums; }
.wv-controls { display: flex; justify-content: center; align-items: center; gap: 36px; margin: 10px 0 8px; }
.wv-ctl { width: 62px; height: 62px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  color: #fff; transition: background .15s, transform .15s; }
.wv-ctl.wv-big { width: 78px; height: 78px; }
.wv-ctl.wv-focused { background: rgba(255, 255, 255, .18); transform: scale(1.06); }
.wv-volume { display: flex; align-items: center; gap: 12px; color: rgba(255, 255, 255, .6); padding: 6px 0; border-radius: 8px; }
.wv-volume .wv-bar { flex: 1; padding: 0; }
.wv-volume.wv-focused .wv-bar-track { height: 10px; }
.wv-volume.wv-focused .wv-bar-fill { background: #fff; }
.wv-np-bottom { display: flex; justify-content: center; gap: 44px; margin-top: 12px; }
.wv-round { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  color: rgba(255, 255, 255, .72); transition: background .15s; }
/* Now Playing is monochrome, as in Apple Music: white over the blurred cover. The red accent stays in the
   library lists. */
.wv-round.wv-heart { color: #fff; }
.wv-np .wv-eq i { background: #fff; }
.wv-round.wv-on { background: rgba(255, 255, 255, .82); color: #1c1c1e; }
.wv-round.wv-focused { box-shadow: 0 0 0 2px #fff; }
.wv-np-right { flex: 1; max-width: 620px; min-width: 0; display: flex; flex-direction: column; }

/* Motion: entrances, page and tab changes, presses. */
@keyframes wv-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes wv-from-right { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes wv-from-left { from { opacity: 0; transform: translateX(-40px); } to { opacity: 1; transform: none; } }
@keyframes wv-settle { from { opacity: 0; transform: scale(.97); } to { opacity: 1; transform: none; } }
@keyframes wv-sheet { from { opacity: 0; transform: translateY(60px) scale(.985); } to { opacity: 1; transform: none; } }
@keyframes wv-cover-in { from { opacity: 0; scale: .86; } to { opacity: 1; scale: 1; } }
@keyframes wv-press { 0% { scale: 1; } 35% { scale: .94; } 100% { scale: 1; } }
@keyframes wv-pop { 0% { scale: .4; opacity: .2; } 55% { scale: 1.35; opacity: 1; } 100% { scale: 1; } }
@keyframes wv-swap { from { scale: .5; opacity: 0; rotate: -30deg; } to { scale: 1; opacity: 1; rotate: 0deg; } }
@keyframes wv-glow { 0% { background: rgba(250, 45, 72, .32); } 100% { background: transparent; } }
@keyframes wv-bump { 0% { scale: 1; } 35% { scale: .93; } 100% { scale: 1; } }
@keyframes wv-busy { 50% { background: rgba(118, 118, 128, .45); } }
.wv-enter { animation: wv-rise .45s cubic-bezier(.2, .8, .2, 1) backwards; }
.wv-from-right { animation: wv-from-right .42s cubic-bezier(.2, .8, .2, 1) both; }
.wv-from-left { animation: wv-from-left .42s cubic-bezier(.2, .8, .2, 1) both; }
.wv-settle { animation: wv-settle .45s cubic-bezier(.2, .8, .2, 1) both; }
.wv-sheet { position: absolute; inset: 0; animation: wv-sheet .6s cubic-bezier(.2, .9, .25, 1) both; }
.wv-sheet .wv-np-cover { animation: wv-cover-in .65s .05s cubic-bezier(.2, .9, .3, 1.15) backwards; }
.wv-sheet .wv-np-left > :not(.wv-np-cover) { animation: wv-rise .5s cubic-bezier(.2, .8, .2, 1) backwards; }
.wv-sheet .wv-np-left > :nth-child(2) { animation-delay: .1s; }
.wv-sheet .wv-np-left > :nth-child(3) { animation-delay: .15s; }
.wv-sheet .wv-np-left > :nth-child(4) { animation-delay: .2s; }
.wv-sheet .wv-np-left > :nth-child(5) { animation-delay: .25s; }
.wv-sheet .wv-np-left > :nth-child(6) { animation-delay: .3s; }
.wv-album-head > :first-child { animation: wv-cover-in .55s cubic-bezier(.2, .9, .3, 1.15) backwards; }
.wv-album-head > :last-child { animation: wv-rise .5s .1s cubic-bezier(.2, .8, .2, 1) backwards; }
.wv-row.wv-current:not(.wv-big) { animation: wv-glow 1.1s ease-out; }
.wv-np-cover.wv-bump { animation: wv-bump .55s cubic-bezier(.3, .7, .3, 1.3); }
.wv-sheet .wv-np-cover.wv-bump { animation: wv-cover-in .65s .05s cubic-bezier(.2, .9, .3, 1.15) backwards,
  wv-bump .55s cubic-bezier(.3, .7, .3, 1.3); }
.wv-pressed { animation: wv-press .34s cubic-bezier(.3, .7, .4, 1); }
.wv-swap, .wv-pop { display: inline-flex; }
.wv-swap { animation: wv-swap .32s cubic-bezier(.2, .9, .3, 1.25) both; }
.wv-pop { animation: wv-pop .5s cubic-bezier(.2, .9, .3, 1.2) both; }
.wv-pill.wv-busy { animation: wv-busy 1.2s ease-in-out infinite; }

.wv-credit { padding: 28px 12px 0; font-size: 11px; color: rgba(255, 255, 255, .22); }
.wv-lyrics { position: relative; flex: 1; min-height: 0; overflow-y: auto; padding: 34vh 6px 40vh; scrollbar-width: none;
  -webkit-mask-image: linear-gradient(transparent, #000 16%, #000 80%, transparent); }
.wv-lyrics::-webkit-scrollbar { display: none; }
.wv-lyric { font-size: 30px; font-weight: 800; line-height: 1.22; letter-spacing: -.3px; padding: 6px 12px;
  margin-bottom: 14px; border-radius: 14px; color: rgba(255, 255, 255, .3); transform-origin: left center;
  transition: color .5s ease, filter .5s ease, transform .5s cubic-bezier(.2, .8, .2, 1), background .15s; }
.wv-lyrics.wv-synced .wv-lyric { filter: blur(1.2px); }
.wv-lyrics.wv-synced .wv-lyric.wv-past { color: rgba(255, 255, 255, .22); }
.wv-lyrics.wv-synced .wv-lyric.wv-active, .wv-lyrics .wv-lyric.wv-focused { filter: none; }
.wv-lyric.wv-active { color: #fff; transform: scale(1.03); }
.wv-lyric.wv-focused { background: rgba(255, 255, 255, .1); }
.wv-lyrics.wv-plain .wv-lyric { font-size: 24px; color: rgba(255, 255, 255, .85); margin-bottom: 4px; }
.wv-lyrics-empty { margin: auto; text-align: center; max-width: 380px; }

.wv-queue { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 6px 4px 0; }
.wv-queue-list { flex: 1; min-height: 0; overflow-y: auto; position: relative; padding-bottom: 40vh; }
.wv-played, .wv-next, .wv-now-row { transition: opacity .45s ease, margin .45s cubic-bezier(.2, .8, .2, 1); }
.wv-played { opacity: .42; }
.wv-played:focus-within { opacity: .9; }
.wv-now-row { margin: 6px 0; }
.wv-queue-list .wv-art { transition: width .45s cubic-bezier(.2, .8, .2, 1), height .45s cubic-bezier(.2, .8, .2, 1),
  border-radius .45s; }
.wv-row { transition: background .35s, min-height .45s cubic-bezier(.2, .8, .2, 1), box-shadow .35s; }
.wv-row.wv-big { min-height: 74px; background: rgba(255, 255, 255, .14); box-shadow: 0 8px 22px rgba(0, 0, 0, .25); }
.wv-row.wv-big .wv-row-title { font-size: 17px; font-weight: 700; color: #fff; }
.wv-row.wv-big.wv-focused { background: rgba(255, 255, 255, .22); }
.wv-modes { display: flex; gap: 10px; margin: 8px 0 18px; }
.wv-mode { flex: 1; height: 40px; border-radius: 12px; background: rgba(255, 255, 255, .14); display: flex;
  align-items: center; justify-content: center; gap: 8px; color: #fff; font-size: 14px; font-weight: 600; }
.wv-mode.wv-on { background: rgba(255, 255, 255, .85); color: #1c1c1e; }
.wv-mode.wv-focused { box-shadow: 0 0 0 2px #fff; }
.wv-queue-title { font-size: 18px; font-weight: 700; margin: 4px 0 2px; }

/* The Quick Access panel: a small Now Playing, blurred cover behind it. */
.wv-qam { position: relative; overflow: hidden; border-radius: 16px; background: #0b0b0d; color: #fff;
  margin: 2px 0 6px; box-shadow: 0 10px 28px rgba(0, 0, 0, .45);
  font-family: "SF Pro Display", "SF Pro Text", -apple-system, "Helvetica Neue", "Motiva Sans", Arial, sans-serif;
  -webkit-font-smoothing: antialiased; }
.wv-qam .wv-bg { inset: -90px; filter: blur(46px) saturate(1.8) brightness(.62); }
.wv-qam-body { position: relative; display: flex; flex-direction: column; padding: 18px 14px 12px; }
.wv-qam-cover { align-self: center; box-shadow: 0 16px 34px rgba(0, 0, 0, .55);
  transition: transform .45s cubic-bezier(.2, .9, .3, 1.2); }
.wv-qam-cover.wv-paused { transform: scale(.88); }
.wv-qam-text { text-align: center; margin-top: 14px; min-width: 0; }
.wv-qam-title { font-size: 17px; font-weight: 700; }
.wv-qam-sub { font-size: 13px; color: rgba(255, 255, 255, .62); margin-top: 1px; }
.wv-qam .wv-bar { padding-top: 10px; }
.wv-qam .wv-bar-track { height: 5px; }
.wv-qam .wv-bar.wv-focused .wv-bar-track, .wv-qam .wv-volume.wv-focused .wv-bar-track { height: 8px; }
.wv-qam .wv-times { font-size: 11px; margin-top: 5px; }
.wv-qam-controls { display: flex; justify-content: center; align-items: center; gap: 14px; margin: 4px 0 2px; }
.wv-qam .wv-ctl { width: 46px; height: 46px; }
.wv-qam .wv-ctl.wv-big { width: 58px; height: 58px; }
.wv-qam .wv-volume { gap: 10px; padding: 6px 2px; }
.wv-qam .wv-volume .wv-bar { padding: 0; }
.wv-qam-links { display: flex; gap: 8px; margin-top: 8px; }
.wv-qam-link { flex: 1; min-width: 0; height: 52px; border-radius: 12px; background: rgba(255, 255, 255, .14);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 0 6px;
  box-sizing: border-box; font-size: 12px; font-weight: 600; color: #fff; transition: background .15s, transform .15s; }
.wv-qam-link span { max-width: 100%; }
.wv-qam-link.wv-focused { background: rgba(255, 255, 255, .26); box-shadow: 0 0 0 2px #fff; }
.wv-qam-link.wv-off { opacity: .45; }
.wv-qam-more { display: flex; align-items: center; gap: 7px; width: 100%; padding: 6px 10px; border-radius: 10px;
  box-sizing: border-box; font-size: 13px; font-weight: 600; color: rgba(255, 255, 255, .55);
  transition: background .15s, color .15s; }
.wv-qam-more span { flex: 1; }
.wv-qam-more.wv-focused { background: rgba(255, 255, 255, .1); color: #fff; }
.wv-qam-more .wv-chevron { transition: transform .25s ease; }
.wv-qam-more.wv-on .wv-chevron { transform: rotate(180deg); }
`;
