import { useEffect, useRef } from "react";

const SENDER_LABELS = {
  customer: "You",
  agent: "Agent",
  assistant: "TRAVIS assistant",
};

export default function MessageList({ messages }) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  if (messages.length === 0) {
    return <p>No messages yet. Write your first message below.</p>;
  }

  return (
    <div className="message-scroll" role="region" aria-label="Message history" tabIndex={0}>
      <ol className="messages">
        {messages.map((m) => (
          <li key={m.id} className="message">
            <p className="message-head">
              <strong>{SENDER_LABELS[m.sender_type] || m.sender_type}</strong>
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