import { useEffect, useState } from 'react';

export type ViewportFormFactor =
  | 'desktop'
  | 'tablet'
  | 'phone'
  | 'fold-book'
  | 'flip-flex'
  | 'flip-cover';

export interface FoldPostureState {
  formFactor: ViewportFormFactor;
  width: number;
  height: number;
  isTouch: boolean;
  isCompact: boolean;
  isFoldBook: boolean;
  isFlipFlex: boolean;
  isCoverScreen: boolean;
  hingeState: 'flat' | 'half-opened' | 'none';
  hingeOrientation: 'vertical' | 'horizontal' | 'none';
}

interface NativeFoldInfo {
  hingeState?: 'flat' | 'half-opened' | 'none';
  orientation?: 'vertical' | 'horizontal' | 'none';
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
}

function readNativeFoldInfo(): NativeFoldInfo | null {
  try {
    const raw = window.AllAccessAndroid?.getFoldPosture?.();
    if (!raw) return null;
    return JSON.parse(raw) as NativeFoldInfo;
  } catch {
    return null;
  }
}

function applyHingeCssVars(nativeInfo: NativeFoldInfo | null): void {
  const root = document.documentElement;
  if (nativeInfo && nativeInfo.hingeState && nativeInfo.hingeState !== 'none') {
    root.style.setProperty('--aa-hinge-top', `${nativeInfo.top ?? 0}px`);
    root.style.setProperty('--aa-hinge-bottom', `${nativeInfo.bottom ?? 0}px`);
    root.style.setProperty('--aa-hinge-left', `${nativeInfo.left ?? 0}px`);
    root.style.setProperty('--aa-hinge-right', `${nativeInfo.right ?? 0}px`);
    root.dataset.fold = `${nativeInfo.hingeState}-${nativeInfo.orientation ?? 'none'}`;
  } else {
    root.dataset.fold = 'flat';
  }
}

function detectViewport(nativeInfo: NativeFoldInfo | null): FoldPostureState {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isTouch =
    window.matchMedia?.('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints ?? 0) > 0;

  const hasDualHorizSegments =
    window.matchMedia?.('(horizontal-viewport-segments: 2)').matches ?? false;
  const hasDualVertSegments =
    window.matchMedia?.('(vertical-viewport-segments: 2)').matches ?? false;
  const isCssFolded = window.matchMedia?.('(device-posture: folded)').matches ?? false;

  let hingeState: FoldPostureState['hingeState'] = nativeInfo?.hingeState ?? 'none';
  let hingeOrientation: FoldPostureState['hingeOrientation'] = nativeInfo?.orientation ?? 'none';

  if (hingeState === 'none' && (hasDualHorizSegments || hasDualVertSegments || isCssFolded)) {
    hingeState = isCssFolded || hasDualVertSegments ? 'half-opened' : 'flat';
    hingeOrientation = hasDualVertSegments ? 'horizontal' : hasDualHorizSegments ? 'vertical' : 'none';
  }

  let formFactor: ViewportFormFactor = 'desktop';

  if (width <= 380 && height <= 430) {
    // Galaxy Z Flip / Motorola Razr outer cover mini-screen
    formFactor = 'flip-cover';
  } else if (
    (hingeState === 'half-opened' && hingeOrientation === 'horizontal') ||
    hasDualVertSegments
  ) {
    // Z Flip Flex mode: bent horizontally cleanly splitting top clock vs bottom controls
    formFactor = 'flip-flex';
  } else if (
    hasDualHorizSegments ||
    (hingeOrientation === 'vertical' && width >= 580) ||
    (isTouch && width >= 660 && width < 1024 && Math.abs(width - height) < 260)
  ) {
    // Galaxy Z Fold / Pixel Fold unfolded nearly-square inner dual-pane display
    formFactor = 'fold-book';
  } else if (width < 768) {
    formFactor = 'phone';
  } else if (width < 1180 && isTouch) {
    formFactor = 'tablet';
  }

  return {
    formFactor,
    width,
    height,
    isTouch,
    isCompact: formFactor === 'phone' || formFactor === 'flip-cover' || formFactor === 'flip-flex',
    isFoldBook: formFactor === 'fold-book',
    isFlipFlex: formFactor === 'flip-flex',
    isCoverScreen: formFactor === 'flip-cover',
    hingeState,
    hingeOrientation,
  };
}

export function useViewportProfile(): FoldPostureState {
  const [nativeFold, setNativeFold] = useState<NativeFoldInfo | null>(() => readNativeFoldInfo());
  const [profile, setProfile] = useState<FoldPostureState>(() => detectViewport(nativeFold));

  useEffect(() => {
    const sync = (nextNative?: NativeFoldInfo | null) => {
      const info = nextNative !== undefined ? nextNative : readNativeFoldInfo();
      applyHingeCssVars(info);
      setProfile(detectViewport(info));
    };

    const onResize = () => sync(nativeFold);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    window.__ALL_ACCESS_ON_FOLD_CHANGE__ = (json: string) => {
      try {
        const parsed = JSON.parse(json) as NativeFoldInfo;
        setNativeFold(parsed);
        sync(parsed);
      } catch {
        // Ignore malformed native posture payload
      }
    };

    applyHingeCssVars(nativeFold);

    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, [nativeFold]);

  return profile;
}
