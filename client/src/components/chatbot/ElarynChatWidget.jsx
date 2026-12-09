import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { sendElarynMessage } from '../../services/chatbot/chatbotService.js';

const QUICK_PROMPTS = [
  'Show me rooms',
  'Check room availability',
  'What time is check-in?',
  'Tell me about your facilities',
];

function createSessionId() {
  if (typeof window === 'undefined') return 'server-session';
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  if (window.crypto?.getRandomValues) {
    const values = new Uint32Array(4);
    window.crypto.getRandomValues(values);
    return `elara-${Date.now().toString(36)}-${Array.from(values, (value) => value.toString(36)).join('-')}`;
  }
  return `elara-${Date.now().toString(36)}`;
}

function initialSessionId() {
  if (typeof window === 'undefined') return 'server-session';
  try {
    const stored = window.sessionStorage.getItem('elaryn2-session-id');
    if (stored && /^[A-Za-z0-9-]{8,100}$/.test(stored)) return stored;
    const next = createSessionId();
    window.sessionStorage.setItem('elaryn2-session-id', next);
    return next;
  } catch {
    return createSessionId();
  }
}

function MessageExtras({ message, onSuggestionClick }) {
  return (
    <>
      {Array.isArray(message.rooms) && message.rooms.length > 0 && (
        <div className="mt-3 space-y-2">
          {message.rooms.map((room) => (
            <article key={room.roomId} className="rounded-lg border border-[#e6e0d4] bg-white p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-[#18382e]">{room.name}</p>
                  <p className="mt-0.5 text-xs text-[#686b64]">
                    {room.category} · {room.bedType || 'Bed preference flexible'} · up to {room.maxOccupancy} guests
                  </p>
                </div>
                <span className="whitespace-nowrap text-right text-sm font-semibold text-[#9a7840]">
                  {room.priceLabel}
                </span>
              </div>
              <Link
                to={`/rooms/${encodeURIComponent(room.roomId)}`}
                className="mt-2 inline-flex text-xs font-semibold text-[#18382e] underline underline-offset-4"
              >
                View room
              </Link>
            </article>
          ))}
        </div>
      )}

      {Array.isArray(message.bookings) && message.bookings.length > 0 && (
        <div className="mt-3 space-y-2">
          {message.bookings.map((booking) => (
            <article key={booking.bookingId} className="rounded-lg border border-[#e6e0d4] bg-white p-3 text-xs">
              <p className="font-semibold text-[#18382e]">{booking.bookingId}</p>
              <p className="mt-1 text-[#686b64]">
                {booking.checkIn} to {booking.checkOut} · {booking.status}
              </p>
              <p className="mt-1 font-medium text-[#9a7840]">{booking.total}</p>
            </article>
          ))}
          <Link to="/account" className="inline-flex text-xs font-semibold text-[#18382e] underline underline-offset-4">
            Open Guest Account
          </Link>
        </div>
      )}

      {message.requiresLogin && (
        <Link
          to="/login"
          className="mt-3 inline-flex rounded-md bg-[#18382e] px-3 py-2 text-xs font-semibold text-white"
        >
          Sign in to continue
        </Link>
      )}

      {Array.isArray(message.suggestions) && message.suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {message.suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSuggestionClick(suggestion)}
              className="rounded-full border border-[#d8cfbf] px-2.5 py-1 text-[11px] text-[#365347] transition hover:bg-[#eee9df] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a7840]"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function MessageBubble({ item, onSuggestionClick }) {
  const isUser = item.role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[90%] rounded-2xl px-3.5 py-3 text-sm leading-relaxed ${
          isUser
            ? 'rounded-br-md bg-[#18382e] text-white'
            : 'rounded-bl-md border border-[#e8e1d6] bg-[#faf8f3] text-[#30352f]'
        }`}
      >
        <p className="whitespace-pre-line">{item.text}</p>
        {!isUser && <MessageExtras message={item} onSuggestionClick={onSuggestionClick} />}
      </div>
    </div>
  );
}

export default function ElarynChatWidget() {
  const [open, setOpen] = useState(false);
  const [sessionId] = useState(initialSessionId);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Hotel Elara. I’m Elaryn, your virtual concierge. I can help you explore rooms, check dates, and find hotel information.',
      suggestions: QUICK_PROMPTS,
    },
  ]);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function sendMessage(rawMessage) {
    const message = rawMessage.trim();
    if (!message || sending) return;

    setError('');
    setDraft('');
    setSending(true);
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: 'user', text: message },
    ]);

    try {
      const result = await sendElarynMessage({ sessionId, message });
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: result.message || 'I’m sorry, I could not complete that request.',
          rooms: result.rooms,
          bookings: result.bookings,
          facilities: result.facilities,
          suggestions: result.suggestions,
          requiresLogin: result.requiresLogin,
          intent: result.intent,
        },
      ]);
    } catch (requestError) {
      const text = requestError.response?.data?.error?.message
        || 'The concierge is temporarily unavailable. Please try again or contact the hotel directly.';
      setError(text);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    void sendMessage(draft);
  }

  return (
    <div className="fixed bottom-4 right-4 z-[80] flex flex-col items-end sm:bottom-6 sm:right-6">
      {open && (
        <section
          id="elaryn-chat-panel"
          aria-label="Elaryn virtual concierge"
          className="mb-3 flex h-[min(620px,calc(100dvh-112px))] w-[min(390px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-[#d9d2c5] bg-white shadow-[0_18px_60px_rgba(11,34,26,0.24)]"
        >
          <header className="flex items-center justify-between bg-[#18382e] px-4 py-3.5 text-white">
            <div>
              <p className="font-serif text-lg">Elaryn</p>
              <p className="text-[11px] tracking-wide text-[#d9d0bd]">HOTEL ELARA VIRTUAL CONCIERGE</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Elaryn chat"
              className="rounded-full px-3 py-2 text-lg text-white/90 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              ×
            </button>
          </header>

          <div ref={listRef} role="log" aria-live="polite" aria-relevant="additions" className="flex-1 space-y-3 overflow-y-auto bg-[#f6f3ec] p-3.5">
            {messages.map((item) => <MessageBubble key={item.id} item={item} onSuggestionClick={sendMessage} />)}
            {sending && (
              <p className="text-xs text-[#77796f]" role="status">Elaryn is typing…</p>
            )}
          </div>

          {error && (
            <p role="alert" className="border-t border-[#eadbd1] bg-[#fff8f3] px-3 py-2 text-xs text-[#8a3b24]">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-[#e8e1d6] bg-white p-3">
            <label className="sr-only" htmlFor="elaryn-chat-input">Message Elaryn</label>
            <input
              ref={inputRef}
              id="elaryn-chat-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={1024}
              placeholder="Ask about rooms or your stay…"
              className="min-w-0 flex-1 rounded-full border border-[#ded7ca] px-4 py-3 text-sm outline-none transition focus:border-[#9a7840] focus:ring-2 focus:ring-[#9a7840]/20"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="rounded-full bg-[#18382e] px-4 py-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </form>
          <div className="flex items-center justify-between border-t border-[#f0ece5] px-4 py-2 text-[10px] text-[#74766f]">
            <span>Secure hotel chat</span>
            <Link to="/contact" className="underline underline-offset-2">Contact concierge</Link>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls="elaryn-chat-panel"
        aria-label={open ? 'Close chat with Elaryn' : 'Chat with Elaryn'}
        className="flex h-14 items-center gap-3 rounded-full bg-[#18382e] px-5 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(11,34,26,0.25)] transition hover:-translate-y-0.5 hover:bg-[#102a22] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9a7840]"
      >
        <span aria-hidden="true" className="text-xl">✦</span>
        <span>{open ? 'Close concierge' : 'Chat with Elaryn'}</span>
      </button>
    </div>
  );
}
