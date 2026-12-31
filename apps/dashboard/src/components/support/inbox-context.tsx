"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Conversation = {
  id: string; name: string; email: string; channel: string; waited: string; unread: number;
  messages: { from: "customer" | "team"; text: string }[];
};
type Inbox = {
  conversations: Conversation[]; unread: number; muted: boolean;
  markRead: (id: string) => void; reply: (id: string, text: string) => void; toggleMuted: () => void;
};

const InboxContext = createContext<Inbox | null>(null);
const MUTED_KEY = "shipchat-muted";

function playSent() {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 660;
  volume.gain.setValueAtTime(0.06, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.15);
  tone.connect(volume).connect(audio.destination);
  tone.onended = () => void audio.close();
  tone.start();
  tone.stop(audio.currentTime + 0.15);
}

export function InboxProvider({ initial, children }: { initial: Conversation[]; children: React.ReactNode }) {
  const [conversations, setConversations] = useState(initial);
  const [muted, setMuted] = useState(false);
  useEffect(() => { try { setMuted(localStorage.getItem(MUTED_KEY) === "1"); } catch { /* storage blocked */ } }, []);

  const markRead = useCallback((id: string) => setConversations((all) =>
    all.some((c) => c.id === id && c.unread > 0) ? all.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) : all), []);
  const reply = useCallback((id: string, text: string) => {
    setConversations((all) => all.map((c) =>
      c.id === id ? { ...c, unread: 0, messages: [...c.messages, { from: "team" as const, text }] } : c));
    if (!muted) playSent();
  }, [muted]);
  const toggleMuted = useCallback(() => {
    try { localStorage.setItem(MUTED_KEY, muted ? "0" : "1"); } catch { /* storage blocked */ }
    setMuted(!muted);
  }, [muted]);

  const value = useMemo(() => ({
    conversations, muted, markRead, reply, toggleMuted, unread: conversations.reduce((sum, c) => sum + c.unread, 0),
  }), [conversations, muted, markRead, reply, toggleMuted]);
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useInbox() {
  const inbox = useContext(InboxContext);
  if (!inbox) throw new Error("useInbox needs InboxProvider");
  return inbox;
}
