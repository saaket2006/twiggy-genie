import { GenieChatPanel } from '../components/GenieChatPanel';

export function GeniePage() {
  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-5xl flex-col px-0 py-0 sm:px-6 sm:py-5">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-[#E8E0D5] bg-white shadow-warm sm:rounded-3xl sm:border">
        <GenieChatPanel />
      </div>
    </div>
  );
}
