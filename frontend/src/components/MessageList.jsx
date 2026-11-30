import { useEffect, useRef } from "react";

const LABELS = {
  customer: { customer: "You", agent: "Agent", assistant: "TRAVIS assistant" },
  agent: { customer: "Customer", agent: "You", assistant: "TRAVIS assistant" },
};

export default function MessageList({ messages, viewerRole = "customer" }) {
  const endRef = useRef(null);
  const labels = LABELS[viewerRole];

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  if (messages.length === 0) {
    return <p>No messages yet.</p>;
  }

  return (
    <div className="message-scroll" role="region" aria-label="Message history" tabIndex={0}>
      <ol className="messages">
        {messages.map((m) => (
          <li
            key={m.id}
            className={`message${m.sender_type === viewerRole ? " message--own" : ""}`}
          >
            <p className="message-head">
              <strong>{labels[m.sender_type] || m.sender_type}</strong>
              <span className="meta"> · {new Date(m.created_at).toLocaleString()}</span>
            </p>
            <p className="message-body">{m.content}</p>
          </li>
        ))}
      </ol>
      <div ref={endRef} />
    </div>
  );
}