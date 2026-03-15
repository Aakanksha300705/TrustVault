import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import api from '../lib/api';

export const EndUserChatbot = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: 'Hi! I’m your privacy assistant. Ask me about requests, consents, security status, or data flow.'
    }
  ]);
  const listRef = useRef(null);

  const suggestions = [
    'How do I raise a rights request?',
    'Show my data flow',
    'What does security status mean?'
  ];

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending) return;

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setSending(true);

    try {
      const { data } = await api.post('/chatbot/ask', { message: text });
      setMessages((prev) => [...prev, { role: 'bot', text: data?.reply || 'I could not generate a response right now.' }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'bot', text: error.response?.data?.message || 'Unable to connect to assistant right now.' }
      ]);
    } finally {
      setSending(false);
    }
  };

  const sendSuggestion = async (text) => {
    if (!text || sending) return;
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);
    try {
      const { data } = await api.post('/chatbot/ask', { message: text });
      setMessages((prev) => [...prev, { role: 'bot', text: data?.reply || 'I could not generate a response right now.' }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'bot', text: error.response?.data?.message || 'Unable to connect to assistant right now.' }
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open ? (
        <div className="w-[350px] rounded-2xl border border-ds-border/80 bg-ds-card/95 shadow-2xl shadow-slate-950/40 backdrop-blur-sm">
          <div className="flex items-center justify-between border-b border-blue-400/20 bg-[linear-gradient(135deg,rgba(29,78,216,0.35),rgba(59,130,246,0.2))] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-100">Privacy Assistant</p>
              <p className="text-xs text-blue-100/90">End-user support chat</p>
            </div>
            <button className="rounded p-1 text-slate-300 hover:bg-slate-800" onClick={() => setOpen(false)}>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={listRef} className="max-h-72 space-y-2 overflow-y-auto px-3 py-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                  message.role === 'user'
                    ? 'ml-auto bg-indigo-600/80 text-white'
                    : 'bg-slate-800/90 text-slate-200'
                }`}
              >
                {message.text}
              </div>
            ))}
            {sending ? <p className="text-xs text-slate-400">Assistant is typing...</p> : null}
          </div>

          <div className="px-3 pb-2">
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  className="rounded-full border border-ds-border bg-ds-secondary px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-ds-accent2 hover:text-slate-100"
                  onClick={() => sendSuggestion(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-ds-border/80 p-3">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') sendMessage();
                }}
                placeholder="Ask about your data rights..."
                className="flex-1 rounded-xl border border-ds-border bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-400"
              />
              <button
                className="rounded-xl bg-indigo-600 px-3 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60"
                onClick={sendMessage}
                disabled={sending || !input.trim()}
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <button
        className="ml-auto flex h-12 w-12 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white shadow-lg shadow-indigo-900/50 transition hover:scale-105"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open privacy assistant"
      >
        <MessageCircle className="h-5 w-5" />
      </button>
    </div>
  );
};
