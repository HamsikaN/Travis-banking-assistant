import { useCallback, useEffect, useMemo, useState } from "react";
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

  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("open"); // open | resolved
  const [changingStatus, setChangingStatus] = useState(false);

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

  const toggleStatus = async () => {
    const next = selected.status === "resolved" ? "open" : "resolved";
    setChangingStatus(true);
    setError(null);
    try {
      const updated = await api.updateConversationStatus(selected.id, next);
      setQueue((prev) =>
        prev.map((c) =>
          c.id === updated.id ? { ...c, status: updated.status, updated_at: updated.updated_at } : c
        )
      );
      setNotice(next === "resolved" ? "Conversation marked as resolved." : "Conversation reopened.");
    } catch (err) {
      const handled = handleError(err);
      if (handled) setError(handled);
    } finally {
      setChangingStatus(false);
    }
  };

  const counts = useMemo(
    () => ({
      open: queue.filter((c) => c.status !== "resolved").length,
      resolved: queue.filter((c) => c.status === "resolved").length,
    }),
    [queue]
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return queue.filter((c) => {
      const inTab = tab === "resolved" ? c.status === "resolved" : c.status !== "resolved";
      const matches = !term || (c.customer_name || "").toLowerCase().includes(term);
      return inTab && matches;
    });
  }, [queue, tab, search]);

  const disconnected = error && error.status === 0;

  return (
    <div className="agent-shell">
      <header className="topbar">
        <h1 className="brand">
          TRAVIS <span>Agent workspace</span>
        </h1>
        <div className="topbar-actions">
          <span className="avatar" aria-hidden="true">{user.email.charAt(0).toUpperCase()}</span>
          <span className="meta">{user.email}</span>
          <button type="button" className="button secondary" onClick={logout}>
            Sign out
          </button>
        </div>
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

      <div className="agent-grid">
        {/* ---------- Left: queue ---------- */}
        <aside className="agent-col" aria-label="Conversation queue">
          <div className="field">
            <label htmlFor="queue-search">Search conversations</label>
            <input
              id="queue-search"
              type="search"
              placeholder="Search by customer name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="tabs" role="group" aria-label="Filter by status">
            <button type="button" className="tab" aria-pressed={tab === "open"} onClick={() => setTab("open")}>
              Open ({counts.open})
            </button>
            <button type="button" className="tab" aria-pressed={tab === "resolved"} onClick={() => setTab("resolved")}>
              Resolved ({counts.resolved})
            </button>
          </div>

          {queueStatus === "loading" ? (
            <p role="status">Loading queue…</p>
          ) : (
            <ConversationList
              conversations={visible}
              selectedId={selectedId}
              heading="Conversation queue"
              emptyText={
                search
                  ? "No conversations match your search."
                  : tab === "resolved"
                  ? "No resolved conversations."
                  : "No open conversations are assigned to you."
              }
              showCustomerName
              onSelect={(id) => {
                setNotice("");
                setSelectedId(id);
              }}
            />
          )}
          <button type="button" className="button secondary" onClick={loadQueue} style={{ marginTop: "0.75rem" }}>
            Refresh queue
          </button>
        </aside>

        {/* ---------- Middle: thread ---------- */}
        <main className="agent-col thread-col">
          {!selected ? (
            <p>{queueStatus === "ready" ? "Select a conversation from the queue." : ""}</p>
          ) : (
            <>
              <div className="thread-header">
                <h2>Conversation with {selected.customer_name}</h2>
                <div className="actions" style={{ margin: 0 }}>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => loadMessages(selected.id)}
                  >
                    Refresh messages
                  </button>
                  <button type="button" className="button" disabled={changingStatus} onClick={toggleStatus}>
                    {selected.status === "resolved" ? "Reopen conversation" : "Resolve conversation"}
                  </button>
                </div>
              </div>

              {threadStatus === "loading" ? (
                <p role="status">Loading messages…</p>
              ) : (
                threadStatus === "ready" && <MessageList messages={messages} viewerRole="agent" />
              )}

              <h2 className="section-title">Reply</h2>
              <MessageComposer
                onSend={handleSend}
                disabled={threadStatus === "loading"}
                label="Your reply to the customer"
                sendLabel="Send reply"
                placeholder="Write your reply to the customer"
              />
            </>
          )}
          <p role="status" className="visually-hidden">{notice}</p>
        </main>

        {/* ---------- Right: details ---------- */}
        <aside className="agent-col" aria-label="Customer and conversation details">
          {selected ? (
            <>
              <section aria-labelledby="customer-heading">
                <h2 id="customer-heading">Customer</h2>
                <div className="avatar large" aria-hidden="true">
                  {(selected.customer_name || "?").charAt(0).toUpperCase()}
                </div>
                <p className="customer-name">{selected.customer_name}</p>
              </section>

              <section aria-labelledby="details-heading">
                <h2 id="details-heading">Conversation details</h2>
                <dl className="details">
                  <dt>Status</dt>
                  <dd>{selected.status === "resolved" ? "Resolved" : "Open"}</dd>
                  <dt>Assigned agent</dt>
                  <dd>You</dd>
                  <dt>Started</dt>
                  <dd>{new Date(selected.created_at).toLocaleString()}</dd>
                  <dt>Last updated</dt>
                  <dd>{new Date(selected.updated_at).toLocaleString()}</dd>
                </dl>
              </section>

              <section className="panel" aria-labelledby="ai-heading">
                <h2 id="ai-heading">AI suggested reply</h2>
                <p>
                  Suggestions grounded in bank documents will appear here once the AI
                  assistant is connected.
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
            </>
          ) : (
            <p>Details appear when you select a conversation.</p>
          )}
        </aside>
      </div>
    </div>
  );
}