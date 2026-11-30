export default function ConversationList({ conversations, selectedId, onSelect }) {
  return (
    <nav aria-label="Your conversations">
      <h2>Conversations</h2>
      {conversations.length === 0 ? (
        <p>You have no conversations yet.</p>
      ) : (
        <ul className="conversation-list">
          {conversations.map((c, index) => (
            <li key={c.id}>
              <button
                type="button"
                className="conversation-button"
                aria-current={c.id === selectedId ? "true" : undefined}
                onClick={() => onSelect(c.id)}
              >
                <span>Support conversation {index + 1}</span>
                <span className="meta">
                  Status: {c.status} · Updated {new Date(c.updated_at).toLocaleString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}