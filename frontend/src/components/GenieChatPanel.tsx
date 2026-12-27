import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import { streamChat } from '../lib/sse';
import { QUICK_GENIE_PROMPTS } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { OrderPreviewCard } from './OrderPreviewCard';
import { ToolTrace } from './ToolTrace';
import { ErrorBanner } from './ErrorBanner';
import type { ChatMessage, OrderPreview, ToolTraceEntry } from '../types/api';

function makeId(prefix = 'msg'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#F4EFE7] px-1 py-0.5 font-mono text-[12px] text-[#B83B19]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-1 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D94E28]" />
              <span>{renderInlineMarkdown(bulletMatch[1])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

interface GenieChatPanelProps {
  compact?: boolean;
  onClose?: () => void;
}

export function GenieChatPanel({ compact = false }: GenieChatPanelProps) {
  const { user } = useAuth();
  const { refreshCart, setActivePreview } = useCart();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, currentStatus]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: makeId('user'),
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const assistantId = makeId('genie');
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      statusSteps: [],
      toolTrace: [],
      preview: null,
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);
    setCurrentStatus('Understanding your request…');

    const controller = new AbortController();
    abortRef.current = controller;

    const patchAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)));
    };

    try {
      await streamChat({
        message: trimmed,
        conversationId,
        signal: controller.signal,
        onEvent: ({ event, data }) => {
          if (event === 'status') {
            const step = String(data.step || data.message || '');
            if (step) {
              setCurrentStatus(step);
              patchAssistant((m) => ({
                ...m,
                statusSteps: [...(m.statusSteps || []), step],
              }));
            }
          } else if (event === 'tool_start') {
            const tool = String(data.tool || 'tool');
            const args =
              data.args && typeof data.args === 'object'
                ? (data.args as Record<string, unknown>)
                : {};
            const entry: ToolTraceEntry = {
              id: makeId('tool'),
              tool,
              args,
              status: 'running',
              timestamp: new Date().toISOString(),
            };
            patchAssistant((m) => ({
              ...m,
              toolTrace: [...(m.toolTrace || []), entry],
            }));
          } else if (event === 'tool_end') {
            const tool = String(data.tool || '');
            const status = data.status === 'error' ? 'error' : 'ok';
            const summary = typeof data.summary === 'string' ? data.summary : undefined;
            patchAssistant((m) => {
              const list = [...(m.toolTrace || [])];
              let idx = -1;
              for (let i = list.length - 1; i >= 0; i -= 1) {
                if (list[i].tool === tool && list[i].status === 'running') {
                  idx = i;
                  break;
                }
              }
              if (idx >= 0) {
                list[idx] = { ...list[idx], status, summary };
              } else {
                list.push({
                  id: makeId('tool'),
                  tool: tool || 'tool',
                  args: {},
                  status,
                  summary,
                  timestamp: new Date().toISOString(),
                });
              }
              return { ...m, toolTrace: list };
            });
            if (tool === 'add_to_cart' || tool === 'update_cart_item' || tool === 'remove_from_cart' || tool === 'clear_cart' || tool === 'place_order') {
              refreshCart();
            }
          } else if (event === 'preview') {
            const previewObj = (data.preview || data) as unknown as OrderPreview;
            if (previewObj && previewObj.confirmation_id) {
              patchAssistant((m) => ({ ...m, preview: previewObj }));
              setActivePreview(previewObj);
            }
          } else if (event === 'token') {
            const chunk = typeof data.text === 'string' ? data.text : '';
            if (chunk) {
              patchAssistant((m) => ({ ...m, content: m.content + chunk }));
            }
          } else if (event === 'done') {
            if (typeof data.conversation_id === 'string') {
              setConversationId(data.conversation_id);
            }
            const reply = typeof data.reply === 'string' ? data.reply : undefined;
            const mode = typeof data.mode === 'string' ? data.mode : undefined;
            patchAssistant((m) => ({
              ...m,
              content: m.content || reply || m.content,
              mode,
              isStreaming: false,
            }));
            refreshCart();
          } else if (event === 'error') {
            const message = String(data.message || 'An error occurred while chatting with Genie.');
            patchAssistant((m) => ({
              ...m,
              error: message,
              isStreaming: false,
            }));
            setError(message);
          }
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const message = err instanceof Error ? err.message : 'Unable to reach Genie right now.';
        patchAssistant((m) => ({ ...m, error: message, isStreaming: false }));
        setError(message);
      } else {
        patchAssistant((m) => ({ ...m, isStreaming: false }));
      }
    } finally {
      setStreaming(false);
      setCurrentStatus(null);
      abortRef.current = null;
      patchAssistant((m) => ({ ...m, isStreaming: false }));
    }
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  function handleReset() {
    abortRef.current?.abort();
    setMessages([]);
    setConversationId(null);
    setError(null);
    setCurrentStatus(null);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#FAF7F2]">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D5] bg-white px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D94E28] text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#1C1917]">Genie Assistant</h3>
            <p className="text-[11px] text-[#78716C]">
              {user?.diet?.toUpperCase()} • {user?.city} • real MCP tools
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E8E0D5] px-2.5 py-1 text-[11px] font-medium text-[#57534E] transition hover:bg-[#F4EFE7]"
          >
            <RotateCcw className="h-3 w-3" />
            New chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0EB] text-[#D94E28]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h4 className="mt-3 font-display text-xl font-semibold text-[#1C1917]">
              What are you craving, {user?.name?.split(' ')[0] || 'friend'}?
            </h4>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#78716C]">
              Genie searches live kitchens, checks your diet &amp; allergens before adding anything, and always previews your order before placing it.
            </p>
            <div className="mt-5 flex max-w-md flex-wrap justify-center gap-2">
              {QUICK_GENIE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="rounded-full border border-[#E8E0D5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C1917] transition hover:border-[#D94E28]/50 hover:bg-[#FDF0EB] hover:text-[#D94E28]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#1C1917] text-[#FAF7F2]'
                      : 'w-full border border-[#E8E0D5] bg-white text-[#1C1917] shadow-warm'
                  }`}
                >
                  {msg.role === 'assistant' && msg.isStreaming && !msg.content && (
                    <div className="flex items-center gap-2 text-xs text-[#78716C]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                      <span>{currentStatus || 'Thinking…'}</span>
                    </div>
                  )}

                  {msg.content &&
                    (msg.role === 'assistant' ? (
                      renderMarkdown(msg.content)
                    ) : (
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                    ))}

                  {msg.error && (
                    <ErrorBanner message={msg.error} className="mt-2" />
                  )}

                  {msg.preview && (
                    <div className="mt-3">
                      <OrderPreviewCard
                        preview={msg.preview}
                        compact={compact}
                        onPlaced={() => navigate('/orders')}
                      />
                    </div>
                  )}

                  {msg.toolTrace && msg.toolTrace.length > 0 && (
                    <ToolTrace entries={msg.toolTrace} />
                  )}

                  {msg.role === 'assistant' && !msg.isStreaming && msg.mode && (
                    <p className="mt-2 text-[10px] font-medium text-[#A8A29E]">
                      Engine: {msg.mode === 'llm' ? 'LLM tool-calling' : msg.mode}
                    </p>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-[#E8E0D5] bg-white p-3">
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} className="mb-2" />}
        {messages.length > 0 && !compact && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {QUICK_GENIE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                disabled={streaming}
                className="shrink-0 rounded-full border border-[#E8E0D5] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#57534E] transition hover:border-[#D94E28]/50 hover:text-[#D94E28] disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Ask Genie: e.g. Spicy veg under ₹300 in 30 min…"
            className="max-h-28 flex-1 resize-none rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#D94E28] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D94E28]/15"
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1C1917] text-white transition hover:bg-[#44403C]"
              aria-label="Stop response"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D94E28] text-white transition hover:bg-[#BF3F1D] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
