import { useEffect, useState } from 'react';
import { MessageSquare, Send, Users } from 'lucide-react';
import type { MediaType } from '../../types';
import { Button } from '../ui/Button';

interface CommentItem {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

interface TitleSocialSectionProps {
  type: MediaType;
  id: number;
  title: string;
}

export function TitleSocialSection({ type, id, title }: TitleSocialSectionProps) {
  const storageKey = `moviemint:comments:${type}:${id}`;
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [author, setAuthor] = useState('');
  const [body, setBody] = useState('');
  const [partyCode, setPartyCode] = useState<string | null>(null);
  const [partyMessages, setPartyMessages] = useState<string[]>([]);
  const [partyInput, setPartyInput] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setComments(raw ? (JSON.parse(raw) as CommentItem[]) : []);
    } catch {
      setComments([]);
    }
  }, [storageKey]);

  const addComment = (event: React.FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    const next: CommentItem[] = [
      {
        id: `c-${Date.now()}`,
        author: author.trim() || 'Guest',
        body: text,
        createdAt: new Date().toLocaleDateString(),
      },
      ...comments,
    ];
    setComments(next);
    setBody('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const startWatchParty = () => {
    const code = `${type.toUpperCase()}-${id}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setPartyCode(code);
    setPartyMessages([`Watch party created for "${title}". Share code ${code}.`]);
  };

  const sendPartyMessage = (event: React.FormEvent) => {
    event.preventDefault();
    const msg = partyInput.trim();
    if (!msg) return;
    setPartyMessages((prev) => [...prev, `You: ${msg}`]);
    setPartyInput('');
  };

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-mint-400" />
          <h2 className="font-display text-lg font-semibold text-white">Comments</h2>
        </div>
        <form onSubmit={addComment} className="mt-4 space-y-2.5">
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Your name (optional)"
            className="h-9 w-full rounded-xl bg-ink-950/70 px-3 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-600 focus:ring-mint-500/50"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share your thoughts on this title…"
              className="h-10 flex-1 rounded-xl bg-ink-950/70 px-3 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-600 focus:ring-mint-500/50"
            />
            <Button type="submit" variant="primary" size="sm">
              <Send className="h-4 w-4" />
              Post
            </Button>
          </div>
        </form>
        <div className="mt-4 space-y-2.5">
          {comments.length === 0 ? (
            <p className="text-xs text-fog-500">No comments yet. Be the first to review.</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="rounded-xl bg-ink-950/50 p-3 ring-1 ring-white/[0.05]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-mint-300">{c.author}</span>
                  <span className="text-fog-600">{c.createdAt}</span>
                </div>
                <p className="mt-1 text-sm text-fog-200">{c.body}</p>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-mint-400" />
            <h2 className="font-display text-lg font-semibold text-white">Watch with Friends</h2>
          </div>
          {!partyCode ? (
            <Button variant="secondary" size="sm" onClick={startWatchParty}>
              Create Party
            </Button>
          ) : (
            <span className="rounded-full bg-mint-500/15 px-3 py-1 text-xs font-semibold text-mint-300 ring-1 ring-mint-500/30">
              {partyCode}
            </span>
          )}
        </div>
        {partyCode ? (
          <div className="mt-4">
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl bg-ink-950/60 p-3 text-xs text-fog-300 ring-1 ring-white/[0.05]">
              {partyMessages.map((msg, i) => (
                <p key={i}>{msg}</p>
              ))}
            </div>
            <form onSubmit={sendPartyMessage} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={partyInput}
                onChange={(e) => setPartyInput(e.target.value)}
                placeholder="Chat with your party…"
                className="h-9 flex-1 rounded-xl bg-ink-950/70 px-3 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-600 focus:ring-mint-500/50"
              />
              <Button type="submit" variant="primary" size="sm">
                Send
              </Button>
            </form>
          </div>
        ) : (
          <p className="mt-3 text-xs leading-relaxed text-fog-500">
            Start a local Watch Party room code to coordinate playback and chat with friends while watching.
          </p>
        )}
      </div>
    </section>
  );
}
