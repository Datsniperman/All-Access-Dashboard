import type {
  AudioMetersFrame,
  AudioRouteConfig,
  ConsoleModel,
  RtaSmoothing,
  RtaSpectrumFrame,
  SystemSnapshot,
} from '@all-access/protocol';
import { ConsoleMirrorWidget } from './widgets/ConsoleMirrorWidget';
import { SplMeterWidget } from './widgets/SplMeterWidget';
import { RtaAnalyzerWidget } from './widgets/RtaAnalyzerWidget';

interface DeskWorkspaceProps {
  snapshot: SystemSnapshot;
  audioMeters: AudioMetersFrame;
  rtaSpectrum: RtaSpectrumFrame;
  selectedRoomId: string;
  isAdmin: boolean;
  canOperateAudio: boolean;
  onSetModel: (model: ConsoleModel) => void;
  onSetFader: (ch: number, faderDb: number) => void;
  onToggleMute: (ch: number) => void;
  onToggleSolo: (ch: number) => void;
  onToggleAutomixHold: () => void;
  onPushPcoNames: (roomId: string) => void;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onResetLeq: () => void;
  onToggleSimulation: (enabled: boolean) => void;
  onChangeSmoothing: (smoothing: RtaSmoothing) => void;
}

export function DeskWorkspace({
  snapshot,
  audioMeters,
  rtaSpectrum,
  selectedRoomId,
  isAdmin,
  canOperateAudio,
  onSetModel,
  onSetFader,
  onToggleMute,
  onToggleSolo,
  onToggleAutomixHold,
  onPushPcoNames,
  onSaveAudioRoute,
  onResetLeq,
  onToggleSimulation,
  onChangeSmoothing,
}: DeskWorkspaceProps) {
  return (
    <main className="glass-enter flex-1 space-y-4 overflow-auto p-4">
      <div className="studio-card rounded-[24px] p-4">
        <ConsoleMirrorWidget
          state={snapshot.consoleMirror}
          canOperate={canOperateAudio}
          onSetModel={onSetModel}
          onSetFader={onSetFader}
          onToggleMute={onToggleMute}
          onToggleSolo={onToggleSolo}
          onToggleAutomixHold={onToggleAutomixHold}
          onPushPcoNames={() => onPushPcoNames(selectedRoomId)}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="studio-card rounded-[24px] p-4">
          <SplMeterWidget
            meters={audioMeters}
            routes={snapshot.audioRoutes}
            smaart={snapshot.smaart}
            settings={{}}
            isAdmin={isAdmin}
            onUpdateSettings={() => {}}
            onSaveAudioRoute={onSaveAudioRoute}
            onResetLeq={onResetLeq}
            onToggleSimulation={onToggleSimulation}
          />
        </div>
        <div className="studio-card rounded-[24px] p-4 lg:col-span-2">
          <RtaAnalyzerWidget
            spectrum={rtaSpectrum}
            onChangeSmoothing={onChangeSmoothing}
            onToggleSimulation={onToggleSimulation}
          />
        </div>
      </div>
    </main>
  );
}
