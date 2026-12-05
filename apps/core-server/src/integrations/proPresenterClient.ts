import type { ProPresenterSlide, ProPresenterState, ServiceItem } from '@all-access/protocol';

const DEMO_SLIDES: Array<{
  cueMatch: string;
  presentation: string;
  slides: ProPresenterSlide[];
}> = [
  {
    cueMatch: '01_Countdown_5m',
    presentation: '01_Countdown_5m',
    slides: [
      { uuid: 'sl-1-0', index: 0, label: 'Countdown Video', text: 'Service begins in 05:00 — Welcome Home!', groupName: 'Intro' },
      { uuid: 'sl-1-1', index: 1, label: 'Welcome Bumper', text: 'We are glad you are here today.', groupName: 'Intro' },
    ],
  },
  {
    cueMatch: '02_Praise_A',
    presentation: '02_Praise_A',
    slides: [
      { uuid: 'sl-2-0', index: 0, label: 'Verse 1', text: 'Let everything that has breath\nPraise the Lord', groupName: 'Verse 1' },
      { uuid: 'sl-2-1', index: 1, label: 'Chorus', text: 'I’ll praise in the valley\nPraise on the mountain', groupName: 'Chorus' },
      { uuid: 'sl-2-2', index: 2, label: 'Bridge', text: 'I won’t be quiet, my God is alive\nHow could I keep it inside', groupName: 'Bridge' },
    ],
  },
  {
    cueMatch: '03_HolyForever_Bb',
    presentation: '03_HolyForever_Bb',
    slides: [
      { uuid: 'sl-3-0', index: 0, label: 'Verse 1', text: 'A thousand generations falling down in worship\nTo sing the song of ages to the Lamb', groupName: 'Verse 1' },
      { uuid: 'sl-3-1', index: 1, label: 'Chorus', text: 'Your name is the highest\nYour name is the greatest', groupName: 'Chorus' },
    ],
  },
  {
    cueMatch: '04_Announcements',
    presentation: '04_Announcements',
    slides: [
      { uuid: 'sl-4-0', index: 0, label: 'Community Groups', text: 'Join a Group this Week — Text GROUPS to 94000', groupName: 'Host' },
      { uuid: 'sl-4-1', index: 1, label: 'Next Steps', text: 'Meet us in the Lobby right after service', groupName: 'Host' },
    ],
  },
  {
    cueMatch: '05_Message_Notes',
    presentation: '05_Message_Notes',
    slides: [
      { uuid: 'sl-5-0', index: 0, label: 'Title Slide', text: 'UNSHAKEABLE\nHebrews 12:28', groupName: 'Message' },
      { uuid: 'sl-5-1', index: 1, label: 'Point 1', text: '1. Anchored in what cannot be moved', groupName: 'Message' },
    ],
  },
];

function normalizeTokens(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t));
}

export interface ProPresenterPollResult {
  state: ProPresenterState;
  changed: boolean;
  cueChanged: boolean;
  cueName: string;
}

export class ProPresenterClient {
  private cueIdx = 0;
  private slideIdx = 0;
  private lastLiveSlideKey = '';
  private state: ProPresenterState = {
    connected: true,
    mode: 'simulator',
    host: '127.0.0.1',
    port: 1025,
    activePresentationName: DEMO_SLIDES[0].presentation,
    activeCueName: DEMO_SLIDES[0].cueMatch,
    autoTrackEnabled: true,
    currentSlide: DEMO_SLIDES[0].slides[0],
    nextSlide: DEMO_SLIDES[0].slides[1] ?? null,
    countdowns: [
      { name: 'Service Countdown', remainingSec: 270, overrun: false },
      { name: 'Segment Target', remainingSec: 420, overrun: false },
    ],
    playlistItems: DEMO_SLIDES.map((d, i) => ({
      uuid: `pl-${i}`,
      name: d.presentation,
      cueMatch: d.cueMatch,
    })),
  };

  getState(): ProPresenterState {
    return this.state;
  }

  toggleAutoTrack(enabled: boolean): ProPresenterState {
    this.state = { ...this.state, autoTrackEnabled: enabled };
    return this.state;
  }

  /**
   * Queries live ProPresenter 7 Network API (`/v1/presentation/active` + `/v1/presentation/slide_index`).
   * Detects presentation & slide changes for real-time auto-tracking of Show Timers.
   */
  async pollLive(host: string, port: number): Promise<ProPresenterPollResult> {
    const prevCue = this.state.activeCueName;
    const prevSlideKey = this.lastLiveSlideKey;

    try {
      const [activeRes, idxRes, statusSlideRes] = await Promise.all([
        fetch(`http://${host}:${port}/v1/presentation/active`, {
          signal: AbortSignal.timeout(1200),
        }),
        fetch(`http://${host}:${port}/v1/presentation/slide_index`, {
          signal: AbortSignal.timeout(1200),
        }),
        fetch(`http://${host}:${port}/v1/status/slide`, {
          signal: AbortSignal.timeout(1200),
        }).catch(() => null),
      ]);

      if (activeRes.ok) {
        const activeJson = (await activeRes.json()) as {
          presentation?: {
            id?: { uuid?: string; name?: string };
            groups?: Array<{
              name?: string;
              slides?: Array<{ enabled?: boolean; text?: string; label?: string }>;
            }>;
          } | null;
        };

        const idxJson = idxRes.ok
          ? ((await idxRes.json()) as {
              presentation_index?: {
                index?: number;
                presentation_id?: { uuid?: string; name?: string };
              } | null;
            })
          : null;

        const statusSlideJson =
          statusSlideRes && statusSlideRes.ok
            ? ((await statusSlideRes.json()) as {
                current?: { text?: string; notes?: string; uuid?: string } | null;
                next?: { text?: string; notes?: string; uuid?: string } | null;
              })
            : null;

        const pres = activeJson.presentation;
        const presName =
          idxJson?.presentation_index?.presentation_id?.name ??
          pres?.id?.name ??
          this.state.activePresentationName;

        // Keep full slide list (including disabled indices so index aligns with PP7 presentation_index)
        const allSlides: ProPresenterSlide[] = [];
        let slideCounter = 0;
        for (const grp of pres?.groups ?? []) {
          for (const sl of grp.slides ?? []) {
            allSlides.push({
              uuid: `${pres?.id?.uuid ?? 'pp'}-${slideCounter}`,
              index: slideCounter,
              label: sl.label || grp.name || `Slide ${slideCounter + 1}`,
              text: sl.text || '(Media / Blank Slide)',
              groupName: grp.name,
            });
            slideCounter += 1;
          }
        }

        const currentIndex = Math.max(0, idxJson?.presentation_index?.index ?? 0);
        const indexedCurrent = allSlides[currentIndex] ?? null;
        const indexedNext = allSlides[currentIndex + 1] ?? null;

        const currentSlide: ProPresenterSlide | null = statusSlideJson?.current
          ? {
              uuid: statusSlideJson.current.uuid || indexedCurrent?.uuid || `cur-${currentIndex}`,
              index: currentIndex,
              label: indexedCurrent?.label || `Slide ${currentIndex + 1}`,
              text: statusSlideJson.current.text || indexedCurrent?.text || '(Media / Blank Slide)',
              groupName: indexedCurrent?.groupName,
            }
          : indexedCurrent ?? this.state.currentSlide;

        const nextSlide: ProPresenterSlide | null = statusSlideJson?.next
          ? {
              uuid: statusSlideJson.next.uuid || indexedNext?.uuid || `nxt-${currentIndex + 1}`,
              index: currentIndex + 1,
              label: indexedNext?.label || `Slide ${currentIndex + 2}`,
              text: statusSlideJson.next.text || indexedNext?.text || '',
              groupName: indexedNext?.groupName,
            }
          : indexedNext;

        const slideKey = `${pres?.id?.uuid ?? presName}:${currentIndex}:${currentSlide?.uuid ?? ''}:${currentSlide?.text ?? ''}`;
        this.lastLiveSlideKey = slideKey;

        this.state = {
          ...this.state,
          connected: true,
          mode: 'live',
          host,
          port,
          activePresentationName: presName,
          activeCueName: presName,
          currentSlide,
          nextSlide,
        };

        const cueChanged = prevCue !== presName;
        const changed = prevSlideKey !== slideKey || cueChanged;
        return {
          state: this.state,
          changed,
          cueChanged,
          cueName: presName,
        };
      }
    } catch {
      // ProPresenter not reachable on host:port; preserve current state
    }

    return {
      state: this.state,
      changed: false,
      cueChanged: false,
      cueName: this.state.activeCueName,
    };
  }

  async advanceSlide(direction: 'next' | 'prev'): Promise<ProPresenterPollResult> {
    if (this.state.mode === 'live') {
      const endpoint =
        direction === 'next'
          ? `/v1/presentation/active/next/trigger`
          : `/v1/presentation/active/previous/trigger`;
      try {
        await fetch(`http://${this.state.host}:${this.state.port}${endpoint}`, {
          signal: AbortSignal.timeout(700),
        });
        // Give ProPresenter ~120ms to commit the slide transition before polling status/slide
        await new Promise((resolve) => setTimeout(resolve, 120));
        return await this.pollLive(this.state.host, this.state.port);
      } catch {
        // Fall through to simulator step if live endpoint unreachable
      }
    }

    const prevCue = this.state.activeCueName;
    const deck = DEMO_SLIDES[this.cueIdx];

    if (direction === 'next') {
      if (this.slideIdx + 1 < deck.slides.length) {
        this.slideIdx += 1;
      } else {
        this.cueIdx = (this.cueIdx + 1) % DEMO_SLIDES.length;
        this.slideIdx = 0;
      }
    } else {
      if (this.slideIdx > 0) {
        this.slideIdx -= 1;
      } else {
        this.cueIdx = (this.cueIdx - 1 + DEMO_SLIDES.length) % DEMO_SLIDES.length;
        this.slideIdx = DEMO_SLIDES[this.cueIdx].slides.length - 1;
      }
    }

    return this.syncDeckSnapshot(prevCue);
  }

  triggerCue(cueName: string): ProPresenterPollResult {
    const prevCue = this.state.activeCueName;
    const idx = DEMO_SLIDES.findIndex(
      (d) =>
        d.cueMatch.toLowerCase().includes(cueName.toLowerCase()) ||
        d.presentation.toLowerCase().includes(cueName.toLowerCase()),
    );
    if (idx >= 0) {
      this.cueIdx = idx;
      this.slideIdx = 0;
    }
    return this.syncDeckSnapshot(prevCue);
  }

  async clearLayer(layer: 'all' | 'text' | 'media' | 'props'): Promise<ProPresenterState> {
    if (this.state.mode === 'live' && this.state.host) {
      const targetPath =
        layer === 'all' ? '/v1/clear/group/All' : `/v1/clear/layer/${layer}`;
      try {
        await fetch(`http://${this.state.host}:${this.state.port}${targetPath}`, {
          signal: AbortSignal.timeout(1000),
        });
      } catch {
        // Soft fail so a booth network blip never crashes control
      }
    }

    if (layer === 'all' || layer === 'text') {
      this.state = {
        ...this.state,
        currentSlide: null,
      };
    }
    return this.state;
  }

  /**
   * Maps a ProPresenter cue/presentation name to the corresponding PCO / Run-of-Show item
   * using exact cue match, substring match, or normalized word-token matching.
   */
  matchCueToServiceItem(cueName: string, items: ServiceItem[]): ServiceItem | null {
    const needle = cueName.trim().toLowerCase();
    if (!needle) return null;

    // 1. Exact or explicit cue match
    const exact = items.find(
      (item) =>
        item.propresenterCue?.toLowerCase() === needle ||
        item.title.toLowerCase() === needle,
    );
    if (exact) return exact;

    // 2. Bidirectional substring match
    const sub = items.find((item) => {
      const cue = item.propresenterCue?.toLowerCase();
      const title = item.title.toLowerCase();
      return (
        (cue && (needle.includes(cue) || cue.includes(needle))) ||
        needle.includes(title) ||
        title.includes(needle)
      );
    });
    if (sub) return sub;

    // 3. Normalized word token match (handles e.g. "Praise (Live Arrangement)" <-> "02_Praise_A")
    const needleTokens = normalizeTokens(cueName);
    if (needleTokens.length === 0) return null;

    let bestItem: ServiceItem | null = null;
    let bestScore = 0;
    for (const item of items) {
      const itemTokens = new Set([
        ...normalizeTokens(item.title),
        ...normalizeTokens(item.propresenterCue ?? ''),
      ]);
      const overlap = needleTokens.filter((t) => itemTokens.has(t)).length;
      if (overlap > bestScore) {
        bestScore = overlap;
        bestItem = item;
      }
    }

    return bestScore > 0 ? bestItem : null;
  }

  private syncDeckSnapshot(prevCue: string): ProPresenterPollResult {
    const deck = DEMO_SLIDES[this.cueIdx];
    const currentSlide = deck.slides[this.slideIdx] ?? null;
    const nextDeck = DEMO_SLIDES[(this.cueIdx + 1) % DEMO_SLIDES.length];
    const nextSlide = deck.slides[this.slideIdx + 1] ?? nextDeck.slides[0] ?? null;

    this.state = {
      ...this.state,
      activePresentationName: deck.presentation,
      activeCueName: deck.cueMatch,
      currentSlide,
      nextSlide,
    };

    return {
      state: this.state,
      changed: true,
      cueChanged: prevCue !== deck.cueMatch,
      cueName: deck.cueMatch,
    };
  }
}
