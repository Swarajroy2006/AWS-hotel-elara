import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowSquareOutIcon,
  CheckIcon,
  DeviceMobileIcon,
  DotsThreeVerticalIcon,
  PaperPlaneTiltIcon,
  RectangleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { sendElarynMessage } from '../../services/chatbot/chatbotService.js';
import DateInput from '../common/DateInput.jsx';
import { addDaysToISODate, formatDateDDMMYYYY, getTodayISODate } from '../../utils/formatters.js';
import elarynLogo from '../../assets/images/logo/Elaryn 2.0 Chatbot Logo.png';
import elarynIcon from '../../assets/images/logo/Elaryn-logo.svg';

const QUICK_PROMPTS = [
  'Show me rooms',
  'Check room availability',
  'What time is check-in?',
  'Tell me about your facilities',
];

const CHAT_SIZES = [
  { value: 'compact', label: 'Compact', icon: DeviceMobileIcon },
  { value: 'standard', label: 'Standard', icon: RectangleIcon },
  { value: 'maximized', label: 'Maximized', icon: ArrowSquareOutIcon },
];

const CHAT_SIZE_CLASSES = {
  compact: 'h-[min(460px,calc(100dvh-112px))] w-[min(320px,calc(100vw-24px))]',
  standard: 'h-[min(560px,calc(100dvh-112px))] w-[min(500px,calc(100vw-24px))]',
  maximized: 'fixed inset-x-3 top-3 bottom-20 h-auto w-auto md:inset-x-[5vw] md:top-8 md:bottom-20',
};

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

function hotelToday() {
  return getTodayISODate('Asia/Kolkata');
}

function nextCalendarDate(date) {
  return addDaysToISODate(date, 1);
}

function MessageExtras({ message, onSuggestionClick, onDateSubmit, minDate }) {
  return (
    <>
      {message.dateSlot && (
        <DatePrompt
          key={message.id}
          dateSlot={message.dateSlot}
          minDate={minDate}
          onSubmit={(date) => onDateSubmit(date, message.id)}
        />
      )}

      {Array.isArray(message.rooms) && message.rooms.length > 0 && (
        <div className="mt-3 space-y-2">
          {message.rooms.map((room) => (
            <article key={room.roomId} className="rounded-lg border elara-hairline bg-white p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-elara-forest">{room.name}</p>
                  <p className="mt-0.5 text-xs text-elara-muted">
                    {room.category} · {room.bedType || 'Bed preference flexible'} · up to {room.maxOccupancy} guests
                  </p>
                </div>
                <span className="whitespace-nowrap text-right text-sm font-semibold text-elara-gold">
                  {room.priceLabel}
                </span>
              </div>
              <Link
                to={`/rooms/${encodeURIComponent(room.roomId)}`}
                className="mt-2 inline-flex text-xs font-semibold text-elara-forest underline underline-offset-4"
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
            <article key={booking.bookingId} className="rounded-lg border elara-hairline bg-white p-3 text-xs">
              <p className="font-semibold text-elara-forest">{booking.bookingId}</p>
              <p className="mt-1 text-elara-muted">
                {formatDateDDMMYYYY(booking.checkIn)} to {formatDateDDMMYYYY(booking.checkOut)} · {booking.status}
              </p>
              <p className="mt-1 font-medium text-elara-gold">{booking.total}</p>
            </article>
          ))}
          <Link to="/account" className="inline-flex text-xs font-semibold text-elara-forest underline underline-offset-4">
            Open Guest Account
          </Link>
        </div>
      )}

      {message.requiresLogin && (
        <Link
          to="/login"
          className="mt-3 inline-flex rounded-md bg-elara-forest px-3 py-2 text-xs font-semibold text-white"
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
              className="rounded-full border border-elara-gold/40 px-2.5 py-1 text-[11px] text-elara-forest transition hover:bg-elara-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-gold"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function DatePrompt({ dateSlot, minDate, onSubmit }) {
  const [date, setDate] = useState('');
  const label = dateSlot === 'CheckInDate' ? 'check-in' : 'check-out';

  function handleSubmit(event) {
    event.preventDefault();
    if (date) onSubmit(date);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 rounded-xl border border-elara-gold/35 bg-elara-cream/55 p-3">
      <label className="block text-xs font-medium text-elara-forest" htmlFor={`elaryn-${dateSlot}`}>
        Choose your {label} date
      </label>
      <div className="mt-2 flex items-center gap-2">
        <DateInput
          id={`elaryn-${dateSlot}`}
          value={date}
          min={minDate}
          onChange={setDate}
          required
          className="min-w-0 flex-1 rounded-lg border border-elara-forest/20 bg-white px-2 py-2 text-sm text-elara-charcoal focus:border-elara-gold focus:outline-none focus:ring-2 focus:ring-elara-gold/20"
          buttonClassName="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-elara-forest/20 bg-white text-elara-forest hover:bg-elara-cream"
        />
        <button
          type="submit"
          disabled={!date}
          className="shrink-0 rounded-lg bg-elara-forest px-3 py-2 text-xs font-medium text-white transition hover:bg-elara-dark disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-gold"
        >
          Send date
        </button>
      </div>
    </form>
  );
}

function MessageBubble({ item, onSuggestionClick, onDateSubmit, minDate }) {
  const isUser = item.role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      {isUser ? (
        <div className="max-w-[90%] rounded-2xl rounded-br-md bg-elara-forest px-3.5 py-3 text-sm leading-relaxed text-white">
          <p className="whitespace-pre-line">{item.text}</p>
        </div>
      ) : (
        <div className="flex max-w-[96%] items-start gap-2">
          <img
            src={elarynIcon}
            alt=""
            aria-hidden="true"
            className="mt-1 h-7 w-7 shrink-0 rounded-full border elara-hairline bg-white object-contain p-0.5"
          />
          <div className="min-w-0 rounded-2xl rounded-bl-md border elara-hairline bg-white px-3.5 py-3 text-sm leading-relaxed text-elara-charcoal">
            <p className="whitespace-pre-line">{item.text}</p>
            <MessageExtras
              message={item}
              onSuggestionClick={onSuggestionClick}
              onDateSubmit={onDateSubmit}
              minDate={minDate}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ElarynChatWidget() {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState('compact');
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [sessionId] = useState(initialSessionId);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [selectedCheckInDate, setSelectedCheckInDate] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Hotel Elara. I’m Elaryn 2.0, your virtual assistant. I can help you explore rooms, check dates, and find hotel information.',
      suggestions: QUICK_PROMPTS,
    },
  ]);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function sendMessage(rawMessage, datePromptId) {
    const message = rawMessage.trim();
    if (!message || sending) return;

    setError('');
    setDraft('');
    setSending(true);
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: 'user', text: datePromptId ? formatDateDDMMYYYY(message) : message },
    ]);

    try {
      const result = await sendElarynMessage({ sessionId, message });
      const datePrompt = datePromptId
        ? messages.find((item) => item.id === datePromptId)
        : [...messages].reverse().find((item) => item.dateSlot);
      const isBookingFlowIntent = ['RoomAvailabilityIntent', 'ReservationIntent'].includes(result.intent);
      if (!isBookingFlowIntent) {
        setSelectedCheckInDate('');
      } else if (datePrompt?.dateSlot === 'CheckInDate' && datePromptId) {
        setSelectedCheckInDate(message);
      } else if (datePrompt?.dateSlot === 'CheckOutDate' && result.dateSlot !== 'CheckOutDate') {
        setSelectedCheckInDate('');
      }
      if (datePrompt) {
        setMessages((current) => current.map((item) => (
          item.id === datePrompt.id ? { ...item, dateSlot: undefined } : item
        )));
      }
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
          dateSlot: result.dateSlot,
        },
      ]);
      if (result.dateSlot === 'CheckInDate') setSelectedCheckInDate('');
    } catch (requestError) {
      const text = requestError.response?.data?.error?.message
        || 'The virtual assistant is temporarily unavailable. Please try again or contact the hotel directly.';
      setError(text);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    void sendMessage(draft);
  }

  const panelPositionClass = size === 'maximized'
    ? CHAT_SIZE_CLASSES.maximized
    : `absolute bottom-[calc(100%+0.5rem)] right-0 ${CHAT_SIZE_CLASSES[size]}`;
  const checkOutMinDate = selectedCheckInDate
    ? nextCalendarDate(selectedCheckInDate)
    : nextCalendarDate(hotelToday());

  return (
    <div className="fixed bottom-3 right-3 z-[80] flex flex-col items-end">
      <section
        id="elaryn-chat-panel"
        aria-label="Elaryn 2.0 virtual assistant"
        aria-hidden={!open}
        inert={open ? undefined : ''}
        className={`flex flex-col overflow-hidden rounded-2xl border elara-hairline bg-elara-ivory shadow-float transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none ${
          open
            ? 'translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none translate-y-3 scale-95 opacity-0'
        } ${panelPositionClass}`}
      >
          <header className="relative z-20 flex items-center justify-between gap-3 bg-elara-forest px-4 py-3 text-elara-ivory">
            <div>
              <img src={elarynLogo} alt="Elaryn 2.0" className="h-10 w-36 object-contain object-left" />
              {size !== 'compact' && (
                <p className="text-[10px] tracking-wide text-elara-ivory/75">
                  HOTEL ELARA VIRTUAL ASSISTANT
                </p>
              )}
            </div>
            <div className="relative flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setSizeMenuOpen((current) => !current)}
                aria-expanded={sizeMenuOpen}
                aria-controls="elaryn-chat-size-menu"
                aria-label="Chat size options"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-elara-ivory transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-gold"
              >
                <DotsThreeVerticalIcon className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSizeMenuOpen(false);
                  launcherRef.current?.focus();
                }}
                aria-label="Close Elaryn 2.0 chat"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-elara-ivory transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-gold"
              >
                <XIcon className="h-5 w-5" aria-hidden="true" />
              </button>
              {sizeMenuOpen && (
                <div
                  id="elaryn-chat-size-menu"
                  role="group"
                  aria-label="Chat size"
                  className="absolute right-12 top-12 z-30 w-40 rounded-xl border elara-hairline bg-white p-2 text-elara-charcoal shadow-float"
                >
                  <p className="px-2 py-1 font-ui text-[10px] font-medium tracking-wide text-elara-muted">
                    CHAT SIZE
                  </p>
                  {CHAT_SIZES.map(({ value, label, icon: SizeIcon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setSize(value);
                        setSizeMenuOpen(false);
                      }}
                      aria-pressed={size === value}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-xs transition ${
                        size === value
                          ? 'bg-elara-cream/70 font-medium text-elara-forest'
                          : 'text-elara-charcoal hover:bg-elara-cream/50'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <SizeIcon className="h-4 w-4 text-elara-muted" aria-hidden="true" />
                        {label}
                      </span>
                      {size === value && <CheckIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </header>

          <div ref={listRef} role="log" aria-live="polite" aria-relevant="additions" className="flex-1 space-y-4 overflow-y-auto bg-elara-ivory p-4">
            {messages.map((item) => (
              <MessageBubble
                key={item.id}
                item={item}
                onSuggestionClick={sendMessage}
                onDateSubmit={(date, promptId) => sendMessage(date, promptId)}
                minDate={item.dateSlot === 'CheckOutDate' ? checkOutMinDate : nextCalendarDate(hotelToday())}
              />
            ))}
            {sending && (
              <p className="pl-9 text-xs text-[#77796f]" role="status">Elaryn 2.0 is typing…</p>
            )}
          </div>

          {error && (
            <p role="alert" className="border-t border-[#eadbd1] bg-[#fff8f3] px-3 py-2 text-xs text-[#8a3b24]">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t elara-hairline bg-white px-3 py-2">
            <label className="sr-only" htmlFor="elaryn-chat-input">Message Elaryn 2.0</label>
            <input
              ref={inputRef}
              id="elaryn-chat-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={1024}
              placeholder="Ask about rooms or your stay…"
              className="min-w-0 flex-1 rounded-lg border border-elara-forest/15 bg-elara-ivory px-3 py-3 text-sm text-elara-charcoal outline-none placeholder:text-elara-muted focus:border-elara-gold focus:ring-2 focus:ring-elara-gold/20"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-elara-forest text-white transition hover:bg-elara-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PaperPlaneTiltIcon className="h-5 w-5" weight="fill" aria-hidden="true" />
            </button>
          </form>
          <div className="flex items-center justify-center gap-3 border-t elara-hairline bg-elara-cream/50 px-4 py-1.5 text-[10px] text-elara-muted">
            <span>Powered by Hotel Elara</span>
            <Link to="/contact" className="text-elara-forest underline underline-offset-2">Contact concierge</Link>
          </div>
      </section>

      <button
        ref={launcherRef}
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          setSizeMenuOpen(false);
        }}
        aria-expanded={open}
        aria-controls="elaryn-chat-panel"
        aria-label={open ? 'Close chat with Elaryn 2.0' : 'Chat with Elaryn 2.0'}
        className="flex h-12 w-12 items-center justify-center rounded-xl bg-elara-forest shadow-float transition hover:-translate-y-0.5 hover:bg-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-elara-gold"
      >
        {open ? (
          <XIcon className="h-6 w-6 text-elara-ivory" aria-hidden="true" />
        ) : (
          <img
            src={elarynIcon}
            alt=""
            aria-hidden="true"
            className="h-10 w-10 object-contain"
          />
        )}
      </button>
    </div>
  );
}
