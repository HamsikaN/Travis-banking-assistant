import { useRef, useState } from "react";

export default function MessageComposer({
  onSend,
  disabled,
  label = "Your message",
  sendLabel = "Send message",
  showMicrophone = true,
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const inputRef = useRef(null);

  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim()) {
      setError("Type a message before sending.");
      inputRef.current?.focus();
      return;
    }
    setError("");
    setSending(true);
    try {
      await onSend(text.trim());
      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  return (
    <form onSubmit={submit} className="composer" noValidate>
      <label htmlFor="message-input">{label}</label>
      <textarea
        id="message-input"
        ref={inputRef}
        rows={3}
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? "composer-error" : undefined}
      />
      {error && (
        <p id="composer-error" role="alert" className="error">
          Error: {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button" disabled={disabled || sending}>
          {sending ? "Sending…" : sendLabel}
        </button>
        {showMicrophone && (
          <button
            type="button"
            className="button secondary"
            disabled
            aria-label="Voice input, not available yet"
          >
            Microphone (coming soon)
          </button>
        )}
      </div>
    </form>
  );
}