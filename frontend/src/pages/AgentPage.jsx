import { useCallback, useEffect, useState } from "react";
import ConversationList from "../components/ConversationList";
import MessageComposer from "../components/MessageComposer";
import MessageList from "../components/MessageList";
import { useAuth } from "../context/AuthContext";
import * as api from "../services/api";

export default function AgentPage() {
  const { user, logout } = useAuth();

  const [queue, setQueue] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [queueStatus, setQueueStatus] = useState("loading");
  const [threadStatus, setThreadStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");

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

  const loadQueue = useCallback(async () => {
    setQueueStatus("loading");
    setError(null);
    try {
      const data = await api.getConversations();
      setQueue(data);
      setSelectedId((current) => current ?? data[0]?.id ?? null);
      setQueueStatus("ready");
    } catch (err) {
      const handled = handleError(err);
      if (handled) {
        setError(handled);
        setQueueStatus("error");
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
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (selectedId) loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  const handleSend = async (content) => {
    const created = await api.sendMessage(selectedId, content);
    setMessages((prev) => [...prev, created]);
    setNotice("Reply sent.");
  };

  const selected = queue.find((c) => c.id === selectedId);
  const disconnected = error && error.status === 0;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Agent Dashboard</h1>
        <p>
          Signed in as {user.email}{" "}
          <button type="button" className="button secondary" onClick={logout}>
            Sign out
          </button>
        </p>
        <p role="status">
          {queueStatus === "ready" &&
            `${queue.length} ${queue.length === 1 ? "conversation" : "conversations"} in your queue.`}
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
            onClick={() => (selectedId ? loadMessages(selectedId) : loadQueue())}
          >
            Try again
          </button>
        </div>
      )}

      <div className="dashboard-body">
        <aside>
          {queueStatus === "loading" ? (
            <p role="status">Loading queue…</p>
          ) : (
            <ConversationList
              conversations={queue}
              selectedId={selectedId}
              heading="Conversation queue"
              emptyText="No conversations are assigned to you."
              showCustomerName
              onSelect={(id) => {
                setNotice("");
                setSelectedId(id);
              }}
            />
          )}
          <button type="button" className="button secondary" onClick={loadQueue}>
            Refresh queue
          </button>
        </aside>

        <main>
          <h2>{selected ? `Conversation with ${selected.customer_name}` : "Conversation"}</h2>
          {!selectedId && queueStatus === "ready" && <p>Select a conversation from the queue.</p>}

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
                threadStatus === "ready" && (
                  <MessageList messages={messages} viewerRole="agent" />
                )
              )}

              <section className="panel" aria-labelledby="ai-heading">
                <h2 id="ai-heading">AI suggested reply</h2>
                <p>
                  Suggestions grounded in bank documents will appear here once the
                  AI assistant is connected.
                </p>
                <button type="button" className="button secondary" disabled>
                  Use suggestion (not available yet)
                </button>
              </section>

              <section className="panel" aria-labelledby="transcript-heading">
                <h2 id="transcript-heading">Voice transcript preview</h2>
                <p>
                  When voice replies are added, your dictated text will appear here
                  for review before it is sent.
                </p>
              </section>

              <section aria-labelledby="reply-heading">
                <h2 id="reply-heading">Reply</h2>
                <MessageComposer
                  onSend={handleSend}
                  disabled={threadStatus === "loading"}
                  label="Your reply to the customer"
                  sendLabel="Send reply"
                />
              </section>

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