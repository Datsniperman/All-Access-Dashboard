import type { OperatorAccount, SystemSnapshot, TapLinkRule } from '@all-access/protocol';
import { CrewPagingWidget } from './widgets/CrewPagingWidget';
import { TapLinkSignageWidget } from './widgets/TapLinkSignageWidget';

interface CrewWorkspaceProps {
  snapshot: SystemSnapshot;
  selectedRoomId: string;
  currentOperator: OperatorAccount | null;
  isAdmin: boolean;
  canOperateShow: boolean;
  canOperateAudio: boolean;
  onSendPage: (targetOperatorId: string | null, message: string, urgent: boolean) => void;
  onConfirmPage: (pageId: string) => void;
  onSetCheckIn: (checkedIn: boolean) => void;
  onSetChildCall: (roomId: string, code: string, note: string) => void;
  onClearChildCall: (roomId: string) => void;
  onSaveTapLink: (defaultUrl: string, rules: TapLinkRule[]) => Promise<void>;
}

export function CrewWorkspace({
  snapshot,
  selectedRoomId,
  currentOperator,
  isAdmin,
  canOperateShow,
  canOperateAudio,
  onSendPage,
  onConfirmPage,
  onSetCheckIn,
  onSetChildCall,
  onClearChildCall,
  onSaveTapLink,
}: CrewWorkspaceProps) {
  return (
    <main className="glass-enter grid flex-1 grid-cols-1 gap-4 overflow-auto p-4 lg:grid-cols-2">
      <div className="studio-card rounded-[24px] p-4">
        <CrewPagingWidget
          operators={snapshot.operators}
          pages={snapshot.crewPages}
          presence={snapshot.crewPresence}
          currentOperator={currentOperator}
          canOperate={canOperateShow || canOperateAudio}
          onSendPage={onSendPage}
          onConfirmPage={onConfirmPage}
          onSetCheckIn={onSetCheckIn}
        />
      </div>
      <div className="studio-card rounded-[24px] p-4">
        <TapLinkSignageWidget
          roomId={selectedRoomId}
          tapLink={snapshot.tapLink}
          childCall={snapshot.childCallByRoom[selectedRoomId] ?? null}
          timingHistory={snapshot.serviceTimingHistory}
          isAdmin={isAdmin}
          canOperateShow={canOperateShow}
          onSetChildCall={onSetChildCall}
          onClearChildCall={onClearChildCall}
          onSaveTapLink={onSaveTapLink}
        />
      </div>
    </main>
  );
}
