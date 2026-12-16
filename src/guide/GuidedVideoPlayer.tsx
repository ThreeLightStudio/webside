import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export type GuidedStep = {
  start: number
  end: number
  title: string
  caption: string
  keys?: string
}

type GuidedVideoPlayerProps = {
  videoSrc: string
  posterSrc: string
  durationFallback: number
  steps: GuidedStep[]
  playLabel: string
  pauseLabel: string
  replayLabel: string
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Guided looping video player with a time-synced floating step caption and
 * interactive clickable chapter progress bars underneath.
 */
export function GuidedVideoPlayer({
  videoSrc,
  posterSrc,
  durationFallback,
  steps,
  playLabel,
  pauseLabel,
  replayLabel
}: GuidedVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(durationFallback)
  const [playing, setPlaying] = useState(true)

  // Reset timeline smoothly whenever the user switches to a different demo clip.
  useEffect(() => {
    setCurrentTime(0)
    setDuration(durationFallback)
    setPlaying(true)
    const el = videoRef.current
    if (!el) return
    el.currentTime = 0
    void el.play().catch(() => { setPlaying(false) })
  }, [videoSrc, durationFallback])

  // Update playhead smoothly via rAF while playing so chapter progress bars glide cleanly.
  useEffect(() => {
    if (!playing) return
    let rafId = 0
    const tick = () => {
      const el = videoRef.current
      if (el) setCurrentTime(el.currentTime)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [playing])

  const activeIndex = Math.max(
    0,
    steps.findIndex((step, idx) =>
      currentTime >= step.start && (currentTime < step.end || idx === steps.length - 1)
    )
  )
  const activeStep = steps[activeIndex] ?? steps[0]

  const togglePlay = () => {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => {})
    } else {
      el.pause()
      setPlaying(false)
    }
  }

  const seekTo = (time: number) => {
    const el = videoRef.current
    if (!el) return
    el.currentTime = time
    setCurrentTime(time)
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => {})
    }
  }

  return (
    <div className="ws-gvid">
      <div className="ws-gvid__stage" onClick={togglePlay}>
        <video
          ref={videoRef}
          key={videoSrc}
          className="ws-gvid__video"
          src={videoSrc}
          poster={posterSrc}
          autoPlay
          loop
          muted
          playsInline
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration
            if (Number.isFinite(d) && d > 0) setDuration(d)
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        />

        {!playing ? (
          <button
            type="button"
            className="ws-gvid__center-play"
            aria-label={playLabel}
            onClick={(e) => { e.stopPropagation(); togglePlay() }}
          >
            <Play size={22} fill="currentColor" aria-hidden="true" />
          </button>
        ) : null}

        {/* Floating live step guide caption */}
        {activeStep ? (
          <div className="ws-gvid__caption" aria-live="polite" onClick={(e) => e.stopPropagation()}>
            <span className="ws-gvid__step-num">{activeIndex + 1}</span>
            <span className="ws-gvid__step-text">{activeStep.caption}</span>
            {activeStep.keys ? <kbd className="ws-gvid__kbd">{activeStep.keys}</kbd> : null}
          </div>
        ) : null}
      </div>

      {/* Clickable chapter timeline + minimal playback controls */}
      <div className="ws-gvid__chapters" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step, idx) => {
          const span = Math.max(0.1, step.end - step.start)
          const fill = idx < activeIndex
            ? 100
            : idx > activeIndex
              ? 0
              : Math.min(100, Math.max(0, ((currentTime - step.start) / span) * 100))
          const isActive = idx === activeIndex
          return (
            <button
              key={step.title}
              type="button"
              className={`ws-gvid__chap${isActive ? ' ws-gvid__chap--active' : idx < activeIndex ? ' ws-gvid__chap--done' : ''}`}
              onClick={() => seekTo(step.start)}
            >
              <span className="ws-gvid__chap-track" aria-hidden="true">
                <span className="ws-gvid__chap-fill" style={{ width: `${fill}%` }} />
              </span>
              <span className="ws-gvid__chap-label">
                <span className="ws-gvid__chap-idx">{idx + 1}.</span> {step.title}
              </span>
            </button>
          )
        })}
      </div>

      <div className="ws-gvid__controls">
        <button type="button" className="ws-gvid__ctrl" onClick={togglePlay}>
          {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
          <span>{playing ? pauseLabel : playLabel}</span>
        </button>
        <button type="button" className="ws-gvid__ctrl" onClick={() => seekTo(0)}>
          <RotateCcw size={13} aria-hidden="true" />
          <span>{replayLabel}</span>
        </button>
        <span className="ws-gvid__clock">
          {formatClock(currentTime)} / {formatClock(duration)}
        </span>
      </div>
    </div>
  )
}
