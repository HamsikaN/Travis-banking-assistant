import { useRef, useState } from "react";

const iconProps = {
  "aria-hidden": "true",
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const PlusIcon = () => (
  <svg {...iconProps}><path d="M12 5v14M5 12h14" /></svg>
);
const MicIcon = () => (
  <svg {...iconProps}><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
const SendIcon = () => (
  <svg {...iconProps}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

export default function MessageComposer({
  onSend,
  disabled,
  label = "Your message",
  sendLabel = "Send message",
  placeholder = "Type your question here",
  showMicrophone = true,
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const inputRef = useRef(null);

  const submit = async (event) => {
    event?.preventDefault();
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

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={submit} className="composer-wrap" noValidate>
      <label htmlFor="message-input" className="visually-hidden">{label}</label>
      <div className="composer-pill">
        <button type="button" className="icon-button" disabled aria-label="Attach a file, not available yet">
          <PlusIcon />
        </button>
        <textarea
          id="message-input"
          ref={inputRef}
          rows={1}
          maxLength={4000}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? "composer-error" : "composer-hint"}
        />
        {showMicrophone && (
          <button type="button" className="icon-button" disabled aria-label="Voice input, not available yet">
            <MicIcon />
          </button>
        )}
        <button type="submit" className="icon-button send" disabled={disabled || sending} aria-label={sendLabel}>
          <SendIcon />
        </button>
      </div>
      {error && (
        <p id="composer-error" role="alert" className="error">
          Error: {error}
        </p>
      )}
      <p id="composer-hint" className="hint">Press Enter to send, Shift+Enter for a new line.</p>
    </form>
  );
}