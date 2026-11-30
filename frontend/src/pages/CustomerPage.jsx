import { useCallback, useEffect, useState } from "react";
import ConversationList from "../components/ConversationList";
import MessageComposer from "../components/MessageComposer";
import MessageList from "../components/MessageList";
import { useAuth } from "../context/AuthContext";
import * as api from "../services/api";

export default function CustomerPage() {
  const { user, logout } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [listStatus, setListStatus] = useState("loading"); // loading | ready | error
  const [threadStatus, setThreadStatus] = useState("idle"); // idle | loading | ready | error
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");

  const handleError = useCallback(
    (err) => {
      if (err.status === 401) {
        logout(); // token expired, so go back to the landing page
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

  const disconnected = error && error.status === 0;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Customer Dashboard</h1>
        <p>
          Signed in as {user.email}{" "}
          <button type="button" className="button secondary" onClick={logout}>
            Sign out
          </button>
        </p>
      </header>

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

      <div className="dashboard-body">
        <aside>
          {listStatus === "loading" ? (
            <p role="status">Loading conversations…</p>
          ) : (
            <ConversationList
              conversations={conversations}
              selectedId={selectedId}
              onSelect={(id) => {
                setNotice("");
                setSelectedId(id);
              }}
            />
          )}
        </aside>

        <main>
          <h2>Messages</h2>
          {!selectedId && listStatus === "ready" && <p>Select or start a conversation.</p>}

          {selectedId && (
            <>
              <button
                type="button"
                className="button secondary"
                onClick={() => loadMessages(selectedId)}
              >
                Refresh messages
              </button>

              {threadStatus === "loading" ? (
                <p role="status">Loading messages…</p>
              ) : (
                threadStatus === "ready" && <MessageList messages={messages} viewerRole="customer" />
              )}

              <MessageComposer onSend={handleSend} disabled={threadStatus === "loading"} />
              <p role="status" className="visually-hidden">
                {notice}
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}