import { create } from 'zustand';
import { createId } from '@/shared/utils/id';
import {
  DEFAULT_STAGE_TRANSFORM,
  type StageTransform,
} from '../hooks/useGestureTransform';
import {
  createInitialTrimRange,
  type TrimRange,
} from '../hooks/useTrimRange';

export type CreatorStep = 'source' | 'frame' | 'trim' | 'edit' | 'sound' | 'finish';
export type MediaSourceKind = 'image' | 'gif' | 'video';
export type StickerShapeMask = 'none' | 'rounded' | 'circle' | 'heart' | 'star' | 'hexagon';

export interface CreatorMediaSource {
  kind: MediaSourceKind;
  file: File | null;
  url: string;
  fileName: string;
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
}

export interface CreatorOverlay {
  id: string;
  kind: 'text' | 'emoji';
  text: string;
  /** Coordenadas normalizadas (-0.5..0.5 relativo ao centro do stage 512x512). */
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color: string;
  strokeColor: string;
  fontFamily: string;
}

export interface CreatorStroke {
  id: string;
  color: string;
  width: number;
  /** Pontos normalizados (0..1 no stage 512x512). */
  points: { x: number; y: number }[];
}

export interface CreatorAudioState {
  mode: 'none' | 'video' | 'file';
  file: File | null;
  fileName: string | null;
  durationSec: number;
  peaks: number[];
}

export interface CreatorSnapshot {
  transform: StageTransform;
  shapeMask: StickerShapeMask;
  whiteOutline: boolean;
  cutoutDataUrl: string | null;
  overlays: CreatorOverlay[];
  strokes: CreatorStroke[];
}

interface CreatorStoreState {
  step: CreatorStep;
  source: CreatorMediaSource | null;
  outputType: 'static' | 'animated';
  soundModeRequested: boolean;
  targetPackId: string | null;

  transform: StageTransform;
  trim: TrimRange;
  staticFrameSec: number;
  muted: boolean;

  shapeMask: StickerShapeMask;
  whiteOutline: boolean;
  cutoutDataUrl: string | null;
  overlays: CreatorOverlay[];
  selectedOverlayId: string | null;
  strokes: CreatorStroke[];

  audio: CreatorAudioState;
  emojis: string[];

  past: CreatorSnapshot[];
  future: CreatorSnapshot[];

  initSession: (options: { packId?: string | null; soundMode?: boolean; lockedOutputType?: 'static' | 'animated' | null }) => void;
  reset: () => void;
  setStep: (step: CreatorStep) => void;
  setSource: (source: CreatorMediaSource) => void;
  setOutputType: (type: 'static' | 'animated') => void;
  setTargetPackId: (packId: string | null) => void;
  setTransform: (transform: StageTransform) => void;
  commitTransform: (transform: StageTransform) => void;
  setTrim: (trim: TrimRange) => void;
  setStaticFrameSec: (sec: number) => void;
  setMuted: (muted: boolean) => void;
  setShapeMask: (mask: StickerShapeMask) => void;
  setWhiteOutline: (enabled: boolean) => void;
  setCutoutDataUrl: (url: string | null) => void;
  addOverlay: (overlay: Omit<CreatorOverlay, 'id'>) => string;
  updateOverlay: (id: string, patch: Partial<CreatorOverlay>, recordHistory?: boolean) => void;
  removeOverlay: (id: string) => void;
  selectOverlay: (id: string | null) => void;
  addStroke: (stroke: Omit<CreatorStroke, 'id'>) => void;
  clearStrokes: () => void;
  setAudio: (patch: Partial<CreatorAudioState>) => void;
  setEmojis: (emojis: string[]) => void;
  undo: () => void;
  redo: () => void;
}

function captureSnapshot(state: CreatorStoreState): CreatorSnapshot {
  return {
    transform: { ...state.transform },
    shapeMask: state.shapeMask,
    whiteOutline: state.whiteOutline,
    cutoutDataUrl: state.cutoutDataUrl,
    overlays: state.overlays.map((o) => ({ ...o })),
    strokes: state.strokes.map((s) => ({ ...s, points: [...s.points] })),
  };
}

const INITIAL_AUDIO: CreatorAudioState = {
  mode: 'none',
  file: null,
  fileName: null,
  durationSec: 0,
  peaks: [],
};

export const useCreatorStore = create<CreatorStoreState>((set, get) => ({
  step: 'source',
  source: null,
  outputType: 'static',
  soundModeRequested: false,
  targetPackId: null,

  transform: { ...DEFAULT_STAGE_TRANSFORM },
  trim: { startSec: 0, endSec: 0 },
  staticFrameSec: 0,
  muted: false,

  shapeMask: 'none',
  whiteOutline: false,
  cutoutDataUrl: null,
  overlays: [],
  selectedOverlayId: null,
  strokes: [],

  audio: { ...INITIAL_AUDIO },
  emojis: ['✨'],

  past: [],
  future: [],

  initSession: ({ packId = null, soundMode = false, lockedOutputType = null }) => {
    const prev = get().source;
    if (prev?.url && prev.url.startsWith('blob:')) {
      URL.revokeObjectURL(prev.url);
    }
    set({
      step: 'source',
      source: null,
      outputType: lockedOutputType ?? (soundMode ? 'animated' : 'static'),
      soundModeRequested: soundMode,
      targetPackId: packId,
      transform: { ...DEFAULT_STAGE_TRANSFORM },
      trim: { startSec: 0, endSec: 0 },
      staticFrameSec: 0,
      muted: false,
      shapeMask: 'none',
      whiteOutline: false,
      cutoutDataUrl: null,
      overlays: [],
      selectedOverlayId: null,
      strokes: [],
      audio: { ...INITIAL_AUDIO },
      emojis: soundMode ? ['🔊'] : ['✨'],
      past: [],
      future: [],
    });
  },

  reset: () => {
    get().initSession({
      packId: get().targetPackId,
      soundMode: get().soundModeRequested,
    });
  },

  setStep: (step) => set({ step }),

  setSource: (source) => {
    const prev = get().source;
    if (prev?.url && prev.url !== source.url && prev.url.startsWith('blob:')) {
      URL.revokeObjectURL(prev.url);
    }
    const isMediaAnimated = source.kind === 'video' || source.kind === 'gif';
    const initialTrim = createInitialTrimRange(source.durationSec);
    const shouldUseVideoAudio = source.kind === 'video' && (get().soundModeRequested || source.hasAudio);

    set({
      source,
      step: 'frame',
      outputType: isMediaAnimated ? 'animated' : 'static',
      transform: { ...DEFAULT_STAGE_TRANSFORM, fit: source.kind === 'image' ? 'contain' : 'cover' },
      trim: initialTrim,
      staticFrameSec: initialTrim.startSec,
      shapeMask: 'none',
      whiteOutline: false,
      cutoutDataUrl: null,
      overlays: [],
      selectedOverlayId: null,
      strokes: [],
      audio:
        shouldUseVideoAudio && source.file
          ? {
              mode: 'video',
              file: source.file,
              fileName: source.fileName,
              durationSec: source.durationSec,
              peaks: [],
            }
          : { ...INITIAL_AUDIO },
      past: [],
      future: [],
    });
  },

  setOutputType: (outputType) => set({ outputType }),
  setTargetPackId: (targetPackId) => set({ targetPackId }),
  setTransform: (transform) => set({ transform }),

  commitTransform: (transform) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      transform,
    });
  },

  setTrim: (trim) =>
    set((state) => ({
      trim,
      staticFrameSec: Math.max(trim.startSec, Math.min(trim.endSec, state.staticFrameSec)),
    })),

  setStaticFrameSec: (staticFrameSec) => set({ staticFrameSec }),
  setMuted: (muted) => set({ muted }),

  setShapeMask: (shapeMask) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      shapeMask,
    });
  },

  setWhiteOutline: (whiteOutline) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      whiteOutline,
    });
  },

  setCutoutDataUrl: (cutoutDataUrl) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      cutoutDataUrl,
    });
  },

  addOverlay: (overlay) => {
    const current = get();
    const id = createId('ovr');
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      overlays: [...current.overlays, { ...overlay, id }],
      selectedOverlayId: id,
    });
    return id;
  },

  updateOverlay: (id, patch, recordHistory = false) => {
    const current = get();
    const nextOverlays = current.overlays.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    if (recordHistory) {
      set({
        past: [...current.past.slice(-24), captureSnapshot(current)],
        future: [],
        overlays: nextOverlays,
      });
    } else {
      set({ overlays: nextOverlays });
    }
  },

  removeOverlay: (id) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      overlays: current.overlays.filter((item) => item.id !== id),
      selectedOverlayId: current.selectedOverlayId === id ? null : current.selectedOverlayId,
    });
  },

  selectOverlay: (selectedOverlayId) => set({ selectedOverlayId }),

  addStroke: (stroke) => {
    const current = get();
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      strokes: [...current.strokes, { ...stroke, id: createId('str') }],
    });
  },

  clearStrokes: () => {
    const current = get();
    if (current.strokes.length === 0) return;
    set({
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: [],
      strokes: [],
    });
  },

  setAudio: (patch) =>
    set((state) => ({
      audio: { ...state.audio, ...patch },
    })),

  setEmojis: (emojis) => set({ emojis }),

  undo: () => {
    const current = get();
    const previous = current.past[current.past.length - 1];
    if (!previous) return;
    set({
      ...previous,
      past: current.past.slice(0, -1),
      future: [captureSnapshot(current), ...current.future.slice(0, 24)],
      selectedOverlayId: null,
    });
  },

  redo: () => {
    const current = get();
    const next = current.future[0];
    if (!next) return;
    set({
      ...next,
      past: [...current.past.slice(-24), captureSnapshot(current)],
      future: current.future.slice(1),
      selectedOverlayId: null,
    });
  },
}));
