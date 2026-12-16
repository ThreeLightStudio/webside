import { ArrowRight, Check, FileDown, PanelRight, Pin, Play, Puzzle, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { openChromeShortcutsPage } from '../chromeApi'
import { createI18n, resolveLocale } from '../i18n'
import type { Locale } from '../i18n'
import {
  GUIDE_NOTICE_VERSION,
  markGuideRead,
  OPEN_SHORTCUTS_GUIDE_MESSAGE,
  SHORTCUTS_GUIDE_PENDING_KEY,
  SIDEPANEL_OPEN_KEY,
  SIDEPANEL_PING_MESSAGE,
  SIDEPANEL_PONG_MESSAGE
} from '../onboardingModel'
import { currentPlatform, shortcutLabels } from '../settingsModel'
import { formatKeysText } from '../shortcutsModel'
import { chromeKv } from '../store/kv'
import { loadGuideNotice, loadLocale, LOCALE_KEY, saveGuideNotice } from '../store/settingsStore'
import { GuidedVideoPlayer } from './GuidedVideoPlayer'
import type { GuidedStep } from './GuidedVideoPlayer'

type GuideTab = 'start' | 'whats-new'
type StepIndex = 1 | 2 | 3
type DemoKind = 'quote' | 'pick' | 'fullpage'

const POLL_MS = 1000

const DEMO_ORDER: DemoKind[] = ['quote', 'pick', 'fullpage']

const DEMO_MEDIA: Record<DemoKind, { video: string; poster: string; duration: number; durationLabel: string }> = {
  quote: { video: './guide/demo-quote.webm', poster: './guide/demo-quote.jpg', duration: 16.6, durationLabel: '0:16' },
  pick: { video: './guide/demo-pick.webm', poster: './guide/demo-pick.jpg', duration: 9.6, durationLabel: '0:10' },
  fullpage: { video: './guide/demo-fullpage.webm', poster: './guide/demo-fullpage.jpg', duration: 23.0, durationLabel: '0:23' }
}

function initialTabFromSearch(search: string): GuideTab {
  const params = new URLSearchParams(search)
  return params.get('tab') === 'whats-new' ? 'whats-new' : 'start'
}

export function GuidePage({ search }: { search: string }) {
  const kv = useMemo(() => chromeKv(), [])
  const [locale, setLocale] = useState<Locale>(resolveLocale('auto'))
  const { t } = useMemo(() => createI18n(locale), [locale])
  const platform = currentPlatform()
  const labels = useMemo(() => shortcutLabels(platform), [platform])

  const [tab, setTab] = useState<GuideTab>(() => initialTabFromSearch(search))
  const [step, setStep] = useState<StepIndex>(1)
  const [panelOpened, setPanelOpened] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [triedDemos, setTriedDemos] = useState<Set<DemoKind>>(() => new Set())
  const [activeModal, setActiveModal] = useState<DemoKind | undefined>(undefined)
  const [windowId, setWindowId] = useState<number | undefined>(undefined)

  const markRead = useCallback(() => {
    void loadGuideNotice(kv).then((current) => {
      if (current.readVersion === GUIDE_NOTICE_VERSION) return
      return saveGuideNotice(kv, markGuideRead(current))
    }).catch(() => {})
  }, [kv])

  useEffect(() => {
    void loadLocale(kv).then((pref) => setLocale(resolveLocale(pref))).catch(() => {})
    const stopLocale = kv.subscribe((changes) => {
      if (LOCALE_KEY in changes) void loadLocale(kv).then((pref) => setLocale(resolveLocale(pref))).catch(() => {})
    })
    if (typeof chrome !== 'undefined' && chrome.windows?.getCurrent) {
      void chrome.windows.getCurrent().then((win) => setWindowId(win.id)).catch(() => {})
    }
    if (tab === 'whats-new') markRead()
    return () => stopLocale()
  }, [kv, markRead, tab])

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = t('guide.pageTitle')
  }, [locale, t])

  // Step 1 live detection: detect whether the Webside side panel is open.
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return
    const onMessage = (message: unknown) => {
      const req = message as { type?: unknown } | null
      if (req?.type === SIDEPANEL_PONG_MESSAGE) {
        setPanelOpened(true)
      }
    }
    const ping = () => {
      chrome.runtime.sendMessage({ type: SIDEPANEL_PING_MESSAGE }).catch(() => {})
      void chrome.storage.session?.get(SIDEPANEL_OPEN_KEY).then((stored) => {
        const at = stored?.[SIDEPANEL_OPEN_KEY]
        if (typeof at === 'number' && Date.now() - at < 4000) setPanelOpened(true)
      }).catch(() => {})
    }
    chrome.runtime.onMessage.addListener(onMessage)
    ping()
    const timer = setInterval(ping, POLL_MS)
    return () => {
      clearInterval(timer)
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [])

  // Step 2 live detection: mirror `chrome.action.getUserSettings().isOnToolbar` (both pin & unpin).
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.action?.getUserSettings) return
    const checkPinned = () => {
      void chrome.action.getUserSettings().then((settings) => {
        setPinned(Boolean(settings.isOnToolbar))
      }).catch(() => {})
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkPinned()
    }
    checkPinned()
    const timer = setInterval(checkPinned, POLL_MS)
    window.addEventListener('focus', checkPinned)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', checkPinned)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // Auto-advance Step 1 -> Step 2 -> Step 3 as the user completes real actions.
  useEffect(() => {
    if (step === 1 && panelOpened) setStep(pinned ? 3 : 2)
  }, [step, panelOpened, pinned])

  useEffect(() => {
    if (step === 2 && pinned) setStep(3)
  }, [step, pinned])

  // Close demo modal with Esc.
  useEffect(() => {
    if (!activeModal) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveModal(undefined)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeModal])

  const handleOpenSidePanel = () => {
    markRead()
    if (typeof chrome !== 'undefined' && chrome.sidePanel?.open && windowId != null) {
      // Must be invoked synchronously inside the click user gesture.
      chrome.sidePanel.open({ windowId }).then(() => {
        setPanelOpened(true)
      }).catch(() => {})
    } else {
      setPanelOpened(true)
    }
  }

  const handleOpenShortcuts = () => {
    markRead()
    if (typeof chrome !== 'undefined') {
      if (chrome.sidePanel?.open && windowId != null) {
        chrome.sidePanel.open({ windowId }).catch(() => {})
      }
      chrome.storage.session?.set({ [SHORTCUTS_GUIDE_PENDING_KEY]: Date.now() }).catch(() => {})
      chrome.runtime?.sendMessage({ type: OPEN_SHORTCUTS_GUIDE_MESSAGE }).catch(() => {})
    }
    void openChromeShortcutsPage()
  }

  const openDemo = (kind: DemoKind) => {
    markRead()
    setTriedDemos((prev) => {
      if (prev.has(kind)) return prev
      const next = new Set(prev)
      next.add(kind)
      return next
    })
    setActiveModal(kind)
  }

  const step3Done = triedDemos.size > 0
  const completedCount = (panelOpened ? 1 : 0) + (pinned ? 1 : 0) + (step3Done ? 1 : 0)
  const progressPercent = completedCount === 0 ? 14 : completedCount === 1 ? 45 : completedCount === 2 ? 75 : 100

  const toggleKeysText = formatKeysText(labels.toggle, labels.apple)
  const pickKeysText = formatKeysText(labels.pick, labels.apple)
  const fullKeysText = formatKeysText(labels.fullPage, labels.apple)
  const saveKeysText = formatKeysText(labels.save, labels.apple)

  const demoSteps = useMemo<Record<DemoKind, GuidedStep[]>>(() => ({
    quote: [
      { start: 0, end: 2.8, title: t('guide.quoteStep1Title'), caption: t('guide.quoteStep1Caption') },
      { start: 2.8, end: 9.0, title: t('guide.quoteStep2Title'), caption: t('guide.quoteStep2Caption'), keys: saveKeysText },
      { start: 9.0, end: 16.6, title: t('guide.quoteStep3Title'), caption: t('guide.quoteStep3Caption') }
    ],
    pick: [
      { start: 0, end: 3.0, title: t('guide.pickStep1Title'), caption: t('guide.pickStep1Caption'), keys: pickKeysText },
      { start: 3.0, end: 5.2, title: t('guide.pickStep2Title'), caption: t('guide.pickStep2Caption') },
      { start: 5.2, end: 9.6, title: t('guide.pickStep3Title'), caption: t('guide.pickStep3Caption'), keys: saveKeysText }
    ],
    fullpage: [
      { start: 0, end: 6.2, title: t('guide.fullStep1Title'), caption: t('guide.fullStep1Caption'), keys: fullKeysText },
      { start: 6.2, end: 9.5, title: t('guide.fullStep2Title'), caption: t('guide.fullStep2Caption') },
      { start: 9.5, end: 18.2, title: t('guide.fullStep3Title'), caption: t('guide.fullStep3Caption') },
      { start: 18.2, end: 23.0, title: t('guide.fullStep4Title'), caption: t('guide.fullStep4Caption'), keys: saveKeysText }
    ]
  }), [fullKeysText, pickKeysText, saveKeysText, t])

  const nextDemo: DemoKind | undefined = activeModal
    ? DEMO_ORDER[DEMO_ORDER.indexOf(activeModal) + 1]
    : undefined

  return (
    <div className="ws-guide-page">
      <header className="ws-guide-top">
        <div className="ws-guide-brand">
          <img className="ws-guide-logo" src="./icons/icon-master.svg" alt="" width={28} height={28} />
          <strong>Webside</strong>
          <span className="ws-guide-ver">v{GUIDE_NOTICE_VERSION}</span>
        </div>
        <div className="ws-guide-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'start'}
            className={`ws-guide-tab${tab === 'start' ? ' ws-guide-tab--active' : ''}`}
            onClick={() => setTab('start')}
          >
            {t('guide.tabStart')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'whats-new'}
            className={`ws-guide-tab${tab === 'whats-new' ? ' ws-guide-tab--active' : ''}`}
            onClick={() => { setTab('whats-new'); markRead() }}
          >
            <Sparkles size={13} aria-hidden="true" />
            {t('guide.tabWhatsNew')}
          </button>
        </div>
      </header>

      <main className="ws-guide-main">
        {tab === 'whats-new' ? (
          <section className="ws-guide-wn">
            <div className="ws-guide-wn__head">
              <span className="ws-guide-wn__pill">{t('guide.whatsNewSub')}</span>
              <h1 className="ws-guide-h1">{t('guide.whatsNewTitle')}</h1>
            </div>
            <div className="ws-guide-wn__grid">
              <article className="ws-guide-wn__card">
                <div className="ws-guide-wn__card-top">
                  <FileDown size={18} aria-hidden="true" />
                  <h2>{t('guide.whatsNew1Title')}</h2>
                  <kbd className="ws-guide-kbd">{fullKeysText}</kbd>
                </div>
                <p>{t('guide.whatsNew1Desc')}</p>
              </article>
              <article className="ws-guide-wn__card">
                <div className="ws-guide-wn__card-top">
                  <Sparkles size={18} aria-hidden="true" />
                  <h2>{t('guide.whatsNew2Title')}</h2>
                </div>
                <p>{t('guide.whatsNew2Desc')}</p>
              </article>
            </div>
            <div className="ws-guide-wn__actions">
              <button type="button" className="ws-guide-cta" onClick={() => setTab('start')}>
                {t('guide.whatsNewTryStart')}
              </button>
              <button type="button" className="ws-guide-outline" onClick={handleOpenShortcuts}>
                {t('guide.openShortcuts')}
              </button>
            </div>
          </section>
        ) : (
          <>
            <h1 className="ws-guide-h1">
              {t('guide.welcomePrefix')} <span className="ws-guide-h1__mark">{t('guide.welcomeHighlight')}</span>
            </h1>

            <div className="ws-guide-grid">
              {/* Left: Progress checklist */}
              <aside className="ws-guide-check">
                <div className="ws-guide-check__head">
                  <strong>{t('guide.checklistTitle')}</strong>
                  <span>{completedCount === 3 ? t('guide.checklistDone') : t('guide.checklistProgress', { step })}</span>
                </div>
                <div className="ws-guide-prog">
                  <div className="ws-guide-prog__fill" style={{ width: `${progressPercent}%` }} />
                </div>
                <ol className="ws-guide-check__list">
                  <li>
                    <button
                      type="button"
                      className={`ws-guide-check__item${step === 1 ? ' ws-guide-check__item--active' : ''}`}
                      onClick={() => setStep(1)}
                    >
                      <span className={`ws-guide-dot${panelOpened ? ' ws-guide-dot--done' : step === 1 ? ' ws-guide-dot--active' : ''}`}>
                        {panelOpened ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : null}
                      </span>
                      <span>{t('guide.step1Label')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={`ws-guide-check__item${step === 2 ? ' ws-guide-check__item--active' : ''}`}
                      onClick={() => setStep(2)}
                    >
                      <span className={`ws-guide-dot${pinned ? ' ws-guide-dot--done' : step === 2 ? ' ws-guide-dot--active' : ''}`}>
                        {pinned ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : null}
                      </span>
                      <span>{t('guide.step2Label')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={`ws-guide-check__item${step === 3 ? ' ws-guide-check__item--active' : ''}`}
                      onClick={() => setStep(3)}
                    >
                      <span className={`ws-guide-dot${step3Done ? ' ws-guide-dot--done' : step === 3 ? ' ws-guide-dot--active' : ''}`}>
                        {step3Done ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : null}
                      </span>
                      <span>
                        {t('guide.step3Label')}
                        {step === 3 ? <span className="ws-guide-check__sub">{t('guide.step3Sub')}</span> : null}
                      </span>
                    </button>
                  </li>
                </ol>
              </aside>

              {/* Right: Focused 1-step-at-a-time stage */}
              {step === 1 ? (
                <section className="ws-guide-stage">
                  <div className="ws-guide-vis">
                    <div className="ws-guide-cbar">
                      <div className="ws-guide-curl" />
                      <span className="ws-guide-cicon ws-guide-cicon--spot" aria-hidden="true"><Puzzle size={17} /></span>
                      <span className="ws-guide-cicon" aria-hidden="true"><PanelRight size={16} /></span>
                    </div>
                    <div className="ws-guide-cdrop">
                      <span className="ws-guide-cdrop__label">{t('guide.step1Extensions')}</span>
                      <div className="ws-guide-cdrop__row">
                        <img className="ws-guide-logo ws-guide-logo--sm" src="./icons/icon-master-small.svg" alt="" width={20} height={20} />
                        <span>Webside</span>
                        <Pin size={13} aria-hidden="true" />
                      </div>
                      <span className="ws-guide-ghost" style={{ width: '82%' }} />
                      <span className="ws-guide-ghost" style={{ width: '66%' }} />
                    </div>
                  </div>
                  <div className="ws-guide-stage__copy">
                    <h2>{t('guide.step1Title')}</h2>
                    <p>{t('guide.step1Desc')}</p>
                    <button type="button" className="ws-guide-cta" onClick={handleOpenSidePanel}>
                      <PanelRight size={16} aria-hidden="true" />
                      {t('guide.step1Action')}
                    </button>
                    <span className="ws-guide-stage__sub">{t('guide.step1Shortcut', { keys: toggleKeysText })}</span>
                  </div>
                </section>
              ) : step === 2 ? (
                <section className="ws-guide-stage">
                  <div className="ws-guide-vis">
                    <div className="ws-guide-cbar">
                      <div className="ws-guide-curl" />
                      <span className="ws-guide-cicon" aria-hidden="true"><Puzzle size={16} /></span>
                      <span className="ws-guide-cicon" aria-hidden="true"><PanelRight size={16} /></span>
                    </div>
                    <div className="ws-guide-spmock">
                      <div className="ws-guide-spmock__head">
                        <img className="ws-guide-logo ws-guide-logo--sm" src="./icons/icon-master-small.svg" alt="" width={20} height={20} />
                        <span>Webside</span>
                        <span className="ws-guide-pinspot" aria-hidden="true"><Pin size={15} /></span>
                        <X size={14} aria-hidden="true" />
                      </div>
                      <div className="ws-guide-spmock__body">{t('guide.step2Hint')}</div>
                    </div>
                  </div>
                  <div className="ws-guide-stage__copy">
                    <h2>{t('guide.step2Title')}</h2>
                    <p>{t('guide.step2Desc')}</p>
                    <div className="ws-guide-stage__row">
                      <span className="ws-guide-pill">{t('guide.step2Live')}</span>
                      <button type="button" className="ws-guide-skip" onClick={() => setStep(3)}>
                        {t('guide.step2Skip')}
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="ws-guide-demos">
                  {/* Block 1: Quote & Note */}
                  <article className="ws-guide-demo">
                    <button
                      type="button"
                      className="ws-guide-dthumb"
                      aria-label={t('guide.demoQuoteTitle')}
                      onClick={() => openDemo('quote')}
                    >
                      <img src={DEMO_MEDIA.quote.poster} alt="" />
                      <span className="ws-guide-dplay" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
                      <span className="ws-guide-ddur">{DEMO_MEDIA.quote.durationLabel}</span>
                    </button>
                    <div className="ws-guide-demo__body">
                      <div className="ws-guide-demo__top">
                        <h2>{t('guide.demoQuoteTitle')}</h2>
                        <kbd className="ws-guide-kbd">{saveKeysText}</kbd>
                      </div>
                      <p>{t('guide.demoQuoteDesc')}</p>
                      <div className="ws-guide-demo__steps" aria-hidden="true">
                        {demoSteps.quote.map((s, i) => (
                          <span key={s.title} className="ws-guide-demo__step">{i + 1}. {s.title}</span>
                        ))}
                      </div>
                      <button type="button" className="ws-guide-demo__btn" onClick={() => openDemo('quote')}>
                        {t(triedDemos.has('quote') ? 'guide.demoTried' : 'guide.demoTry')}
                      </button>
                    </div>
                  </article>

                  {/* Block 2: Area Picker (Dedicated) */}
                  <article className="ws-guide-demo">
                    <button
                      type="button"
                      className="ws-guide-dthumb"
                      aria-label={t('guide.demoPickTitle')}
                      onClick={() => openDemo('pick')}
                    >
                      <img src={DEMO_MEDIA.pick.poster} alt="" />
                      <span className="ws-guide-dplay" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
                      <span className="ws-guide-ddur">{DEMO_MEDIA.pick.durationLabel}</span>
                    </button>
                    <div className="ws-guide-demo__body">
                      <div className="ws-guide-demo__top">
                        <h2>{t('guide.demoPickTitle')}</h2>
                        <kbd className="ws-guide-kbd">{pickKeysText}</kbd>
                      </div>
                      <p>{t('guide.demoPickDesc')}</p>
                      <div className="ws-guide-demo__steps" aria-hidden="true">
                        {demoSteps.pick.map((s, i) => (
                          <span key={s.title} className="ws-guide-demo__step">{i + 1}. {s.title}</span>
                        ))}
                      </div>
                      <button type="button" className="ws-guide-demo__btn" onClick={() => openDemo('pick')}>
                        {t(triedDemos.has('pick') ? 'guide.demoTried' : 'guide.demoTry')}
                      </button>
                    </div>
                  </article>

                  {/* Block 3: Full-Page Capture (Dedicated) */}
                  <article className="ws-guide-demo">
                    <button
                      type="button"
                      className="ws-guide-dthumb"
                      aria-label={t('guide.demoFullTitle')}
                      onClick={() => openDemo('fullpage')}
                    >
                      <img src={DEMO_MEDIA.fullpage.poster} alt="" />
                      <span className="ws-guide-dplay" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
                      <span className="ws-guide-ddur">{DEMO_MEDIA.fullpage.durationLabel}</span>
                    </button>
                    <div className="ws-guide-demo__body">
                      <div className="ws-guide-demo__top">
                        <h2>{t('guide.demoFullTitle')}</h2>
                        <span className="ws-guide-new">{t('guide.demoFullBadge')}</span>
                        <kbd className="ws-guide-kbd">{fullKeysText}</kbd>
                      </div>
                      <p>{t('guide.demoFullDesc')}</p>
                      <div className="ws-guide-demo__steps" aria-hidden="true">
                        {demoSteps.fullpage.map((s, i) => (
                          <span key={s.title} className="ws-guide-demo__step">{i + 1}. {s.title}</span>
                        ))}
                      </div>
                      <button type="button" className="ws-guide-demo__btn" onClick={() => openDemo('fullpage')}>
                        {t(triedDemos.has('fullpage') ? 'guide.demoTried' : 'guide.demoTry')}
                      </button>
                    </div>
                  </article>

                  <div className="ws-guide-foot">
                    <span>{t('guide.localFooter')}</span>
                    <button type="button" className="ws-guide-foot__link" onClick={handleOpenShortcuts}>
                      {t('guide.openShortcuts')}
                    </button>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </main>

      {/* Video Demo Modal */}
      {activeModal ? (
        <div className="ws-guide-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setActiveModal(undefined) }}>
          <section className="ws-guide-modal" role="dialog" aria-modal="true">
            <div className="ws-guide-modal__head">
              <strong>
                {activeModal === 'quote'
                  ? t('guide.modalQuoteHead')
                  : activeModal === 'pick'
                    ? t('guide.modalPickHead')
                    : t('guide.modalFullHead')}
              </strong>
              <button type="button" className="ws-guide-modal__x" aria-label={t('guide.modalClose')} onClick={() => setActiveModal(undefined)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <GuidedVideoPlayer
              videoSrc={DEMO_MEDIA[activeModal].video}
              posterSrc={DEMO_MEDIA[activeModal].poster}
              durationFallback={DEMO_MEDIA[activeModal].duration}
              steps={demoSteps[activeModal]}
              playLabel={t('guide.videoPlay')}
              pauseLabel={t('guide.videoPause')}
              replayLabel={t('guide.videoReplay')}
            />

            <div className="ws-guide-modal__foot">
              <span className="ws-guide-modal__tip">
                {activeModal === 'quote'
                  ? t('guide.modalQuoteTip')
                  : activeModal === 'pick'
                    ? t('guide.modalPickTip')
                    : t('guide.modalFullTip')}
              </span>
              <div className="ws-guide-modal__actions">
                {nextDemo ? (
                  <button type="button" className="ws-guide-next" onClick={() => openDemo(nextDemo)}>
                    <span>{t('guide.modalNext')}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                ) : null}
                <button type="button" className="ws-guide-done" onClick={() => setActiveModal(undefined)}>
                  {t('guide.modalDone')}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
