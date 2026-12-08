import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { ListSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { Ban, Flag, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import type { Conversation, Message } from '@shared/types';

interface ConversationWithMatch extends Conversation {
  matches?: {
    id: string;
    status: string;
    lost_reports?: { title: string } | null;
    found_reports?: { title: string } | null;
  } | null;
}

export function MessagesPage() {
  const { conversationId } = useParams();
  const { profile } = useAuth();

  const [conversations, setConversations] = useState<ConversationWithMatch[]>([]);
  const [activeId, setActiveId] = useState<string | null>(conversationId ?? null);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const list = await apiRequest<ConversationWithMatch[]>('/conversations');
      setConversations(list);
      if (!activeId && list.length > 0) {
        setActiveId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [activeId]);

  const loadMessages = useCallback(async (cid: string) => {
    try {
      const data = await apiRequest<{ conversation: Conversation; messages: Message[] }>(
        `/conversations/${cid}/messages`
      );
      setActiveConv(data.conversation);
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages.');
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) return;
    loadMessages(activeId);

    if (!supabase) return;
    const channel = supabase
      .channel(`conv-messages-${activeId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) =>
            prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
          );
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [activeId, loadMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    setError(null);
    try {
      const created = await apiRequest<Message>(`/conversations/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: draft.trim() }),
      });
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleBlock = async () => {
    if (!activeId || !window.confirm('Block this conversation? No further messages can be sent.')) {
      return;
    }
    try {
      const updated = await apiRequest<Conversation>(`/conversations/${activeId}/block`, {
        method: 'POST',
      });
      setActiveConv(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to block conversation.');
    }
  };

  const handleReportMessage = async (msgId: string) => {
    const reason = window.prompt('Describe why you are reporting this message:');
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiRequest('/user-reports', {
        method: 'POST',
        body: JSON.stringify({
          target_type: 'message',
          target_id: msgId,
          reason: reason.trim(),
        }),
      });
      window.alert('Message reported to administrators.');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to submit report.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
          Safe In-App Messaging
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Coordinate verified handoffs safely without sharing phone numbers or private addresses.
        </p>
      </div>

      {error && <div className="trace-card p-3.5 text-sm text-[var(--danger)]">{error}</div>}

      {conversations.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No active conversations"
          description="Safe messaging unlocks automatically once an ownership verification claim is approved."
          actionLabel="View AI Matches"
          actionTo="/matches"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="trace-card p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-2 pb-1">
              Verified Threads
            </h2>
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className="w-full text-left rounded-xl p-3 text-sm border transition-colors cursor-pointer"
                style={
                  activeId === c.id
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--primary) 10%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--primary) 35%, var(--border))',
                      }
                    : { borderColor: 'transparent' }
                }
              >
                <p className="font-semibold truncate">
                  {c.matches?.found_reports?.title ||
                    c.matches?.lost_reports?.title ||
                    'Recovery Thread'}
                </p>
                {c.is_blocked && (
                  <span className="text-[10px] text-[var(--danger)] font-bold">BLOCKED</span>
                )}
              </button>
            ))}
          </div>

          <div className="trace-card md:col-span-2 flex flex-col h-[540px] overflow-hidden">
            <div
              className="flex items-center justify-between px-5 py-3.5 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                Protected Recovery Channel
              </span>
              {activeConv && !activeConv.is_blocked && (
                <button
                  type="button"
                  onClick={handleBlock}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--danger)] hover:underline cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" /> Block Thread
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center">
                  <p className="text-sm text-[var(--muted)] max-w-xs">
                    Start coordinating a safe campus security desk or public venue handoff.
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender_id === profile?.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs"
                        style={{
                          backgroundColor: isMine ? 'var(--primary)' : 'var(--surface-muted)',
                          color: isMine ? 'var(--primary-fg)' : 'var(--text)',
                        }}
                      >
                        <p>{m.body}</p>
                      </div>
                      <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-[var(--muted)]">
                        <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                        {!isMine && (
                          <button
                            type="button"
                            onClick={() => handleReportMessage(m.id)}
                            className="inline-flex items-center gap-0.5 hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Flag className="h-2.5 w-2.5" /> Report
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-4 border-t flex gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={Boolean(activeConv?.is_blocked)}
                placeholder={
                  activeConv?.is_blocked
                    ? 'Conversation is blocked.'
                    : 'Type a safe handoff message...'
                }
                className="trace-input flex-1"
              />
              <button
                type="submit"
                disabled={sending || Boolean(activeConv?.is_blocked) || !draft.trim()}
                className="trace-btn-primary px-4"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
