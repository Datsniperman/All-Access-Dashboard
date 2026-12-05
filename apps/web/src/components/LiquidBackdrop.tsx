import { memo } from 'react';

export const LiquidBackdrop = memo(function LiquidBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      <div className="liquid-orb-a absolute -left-24 -top-24 h-[34rem] w-[34rem] rounded-full opacity-80 blur-3xl" />
      <div className="liquid-orb-b absolute -right-28 top-1/4 h-[36rem] w-[36rem] rounded-full opacity-75 blur-3xl" />
      <div className="liquid-orb-c absolute -bottom-32 left-1/3 h-[30rem] w-[30rem] rounded-full opacity-70 blur-3xl" />
    </div>
  );
});
