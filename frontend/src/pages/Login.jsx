import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [params] = useSearchParams();
  const isAgent = params.get("role") === "agent";
  const roleLabel = isAgent ? "Agent" : "Customer";
  const otherRole = isAgent ? "customer" : "agent";
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const found = {};
    if (!email.trim()) found.email = "Enter your email address.";
    else if (!/^\S+@\S+\.\S+$/.test(email)) found.email = "Enter a valid email address.";
    if (!password) found.password = "Enter your password.";
    return found;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const me = await login(email.trim(), password);
      navigate(me.role === "agent" ? "/agent" : "/customer", { replace: true });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="center-page">
      <main className="auth-card">
        <div className="orb small" aria-hidden="true" />
        <h1>{roleLabel} Login</h1>

        {formError && (
          <p role="alert" className="error auth-alert">
            Error: {formError}
          </p>
        )}

        <form onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errors.email ? "true" : "false"}
              aria-describedby={errors.email ? "email-error" : undefined}
            />
            {errors.email && <span id="email-error" className="error">Error: {errors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={errors.password ? "true" : "false"}
              aria-describedby={errors.password ? "password-error" : undefined}
            />
            {errors.password && <span id="password-error" className="error">Error: {errors.password}</span>}
          </div>

          <button type="submit" className="button" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="auth-links">
          <Link to={`/login?role=${otherRole}`}>
            Switch to {otherRole === "agent" ? "agent" : "customer"} login
          </Link>
          <Link to="/">Back to home</Link>
        </div>
      </main>
    </div>
  );
}