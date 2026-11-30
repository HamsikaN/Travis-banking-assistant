export default function ConversationList({
  conversations,
  selectedId,
  onSelect,
  heading = "Conversations",
  emptyText = "You have no conversations yet.",
  showCustomerName = false,
}) {
  return (
    <nav aria-label={heading}>
      <h2>{heading}</h2>
      {conversations.length === 0 ? (
        <p>{emptyText}</p>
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
                <span>
                  {showCustomerName && c.customer_name
                    ? c.customer_name
                    : `Support conversation ${index + 1}`}
                </span>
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