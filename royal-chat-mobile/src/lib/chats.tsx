import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { chats as initial, type Chat } from "./data";

// Stored on the phone only (no backend yet). Replies are simulated.
type Store = {
  chats: Chat[];
  markRead: (id: string) => void;
  send: (id: string, text: string) => void;
  deleteMessage: (chatId: string, messageId: string) => void;
  togglePin: (id: string) => void;
  reset: () => void;
};
const Ctx = createContext<Store | null>(null);
const KEY = "royal-chats-v1";

const replies = ["Got it, thanks!", "Sounds good to me.", "Let me check and get back to you.", "Perfect 👍", "Talk soon!"];

export function ChatsProvider({ children }: { children: ReactNode }) {
  const [chats, setChats] = useState<Chat[]>(initial);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setChats(JSON.parse(raw) as Chat[]);
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(chats)).catch(() => {});
  }, [chats]);

  const markRead = useCallback((id: string) => {
    setChats((cs) => cs.map((c) => (c.contact.id === id && c.unread ? { ...c, unread: 0 } : c)));
  }, []);

  const send = useCallback((id: string, text: string) => {
    const stamp = Date.now();
    setChats((cs) =>
      cs.map((c) =>
        c.contact.id === id
          ? {
              ...c,
              preview: text,
              time: "Now",
              typing: false,
              messages: [...c.messages, { id: `m${stamp}`, kind: "text", from: "me", text, time: "Now" }],
            }
          : c,
      ),
    );
    // Simulated reply so the conversation feels alive until real messaging exists.
    setTimeout(() => setChats((cs) => cs.map((c) => (c.contact.id === id ? { ...c, typing: true } : c))), 600);
    setTimeout(() => {
      const reply = replies[stamp % replies.length];
      setChats((cs) =>
        cs.map((c) =>
          c.contact.id === id
            ? {
                ...c,
                typing: false,
                preview: reply,
                time: "Now",
                messages: [...c.messages, { id: `r${stamp}`, kind: "text", from: "them", text: reply, time: "Now" }],
              }
            : c,
        ),
      );
    }, 2200);
  }, []);

  const deleteMessage = useCallback((chatId: string, messageId: string) => {
    setChats((cs) =>
      cs.map((c) => {
        if (c.contact.id !== chatId) return c;
        const messages = c.messages.filter((m) => m.id !== messageId);
        const last = messages[messages.length - 1];
        return {
          ...c,
          messages,
          preview: last ? (last.kind === "text" ? last.text : last.name) : "No messages",
        };
      }),
    );
  }, []);

  const togglePin = useCallback((id: string) => {
    setChats((cs) => cs.map((c) => (c.contact.id === id ? { ...c, pinned: !c.pinned } : c)));
  }, []);

  const reset = useCallback(() => setChats(initial), []);

  const value = useMemo(
    () => ({ chats, markRead, send, deleteMessage, togglePin, reset }),
    [chats, markRead, send, deleteMessage, togglePin, reset],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useChats() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useChats must be used inside ChatsProvider");
  return v;
}
