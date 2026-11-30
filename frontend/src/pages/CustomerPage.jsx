import { useCallback, useEffect, useRef, useState } from "react";
import ConversationList from "../components/ConversationList";
import MessageComposer from "../components/MessageComposer";
import MessageList from "../components/MessageList";
import { useAuth } from "../context/AuthContext";
import * as api from "../services/api";

const QUICK_ACTIONS = [
  "My card isn't working",
  "Report a suspicious transaction",
  "Compare loan options",
  "Update my contact details",
];

export default function CustomerPage() {
  const { user, logout } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [listStatus, setListStatus] = useState("loading");
  const [threadStatus, setThreadStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [showList, setShowList] = useState(false);
  const toggleRef = useRef(null);

  const handleError = useCallback(
    (err) => {
      if (err.status === 401) {
        logout();
        return null;
      }
      return err;
    },
    [logout]
  );

  const loadConversations = useCallback(async () => {
    setListStatus("loading");
    setError(null);
    try {
      const data = await api.getConversations();
      setConversations(data);
      setSelectedId((current) => current ?? data[0]?.id ?? null);
      setListStatus("ready");
    } catch (err) {
      const handled = handleError(err);
      if (handled) {
        setError(handled);
        setListStatus("error");
      }
    }
  }, [handleError]);

  const loadMessages = useCallback(
    async (id) => {
      setThreadStatus("loading");
      setError(null);
      try {
        setMessages(await api.getMessages(id));
        setThreadStatus("ready");
      } catch (err) {
        const handled = handleError(err);
        if (handled) {
          setError(handled);
          setThreadStatus("error");
        }
      }
    },
    [handleError]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedId) loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  const handleSend = async (content) => {
    const created = await api.sendMessage(selectedId, content);
    setMessages((prev) => [...prev, created]);
    setNotice("Message sent.");
  };

  const sendQuickAction = (text) => {
    handleSend(text).catch((err) => {
      const handled = handleError(err);
      if (handled) setError(handled);
    });
  };

  const closeDrawer = () => {
    setShowList(false);
    toggleRef.current?.focus();
  };

  const disconnected = error && error.status === 0;
  const initial = user.email.charAt(0).toUpperCase();
  const showWelcome = threadStatus === "ready" && messages.length === 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <h1 className="brand">
          TRAVIS <span>Banking assistant</span>
        </h1>
        <div className="topbar-actions">
          <button
            type="button"
            ref={toggleRef}
            className="button secondary"
            aria-expanded={showList}
            aria-controls="conversation-drawer"
            onClick={() => setShowList((open) => !open)}
          >
            Conversations
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={!selectedId}
            onClick={() => loadMessages(selectedId)}
          >
            Refresh
          </button>
          <span className="avatar" aria-hidden="true">{initial}</span>
          <span className="meta">{user.email}</span>
          <button type="button" className="button secondary" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      {showList && (
        <aside
          id="conversation-drawer"
          className="drawer"
          onKeyDown={(e) => e.key === "Escape" && closeDrawer()}
        >
          {listStatus === "loading" ? (
            <p role="status">Loading conversations…</p>
          ) : (
            <ConversationList
              conversations={conversations}
              selectedId={selectedId}
              onSelect={(id) => {
                setNotice("");
                setSelectedId(id);
                closeDrawer();
              }}
            />
          )}
        </aside>
      )}

      {error && (
        <div role="alert" className="banner">
          <p>
            {disconnected ? "Disconnected: " : "Error: "}
            {error.message}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => (selectedId ? loadMessages(selectedId) : loadConversations())}
          >
            Try again
          </button>
        </div>
      )}

      <main className="chat-main">
        {listStatus === "loading" || threadStatus === "loading" ? (
          <p role="status">Loading…</p>
        ) : showWelcome ? (
          <section className="welcome" aria-labelledby="welcome-heading">
            <div className="orb" aria-hidden="true" />
            <h2 id="welcome-heading">
              Hello!
              <br />
              How may I assist you with your banking needs today?
            </h2>
            <ul className="chips" aria-label="Quick actions">
              {QUICK_ACTIONS.map((text) => (
                <li key={text} style={{ listStyle: "none" }}>
                  <button type="button" className="chip" onClick={() => sendQuickAction(text)}>
                    {text}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : threadStatus === "ready" ? (
          <MessageList messages={messages} viewerRole="customer" />
        ) : (
          <div style={{ flex: 1 }} />
        )}

        {selectedId && (
          <MessageComposer onSend={handleSend} disabled={threadStatus === "loading"} />
        )}
        <p role="status" className="visually-hidden">{notice}</p>
      </main>
    </div>
  );
}