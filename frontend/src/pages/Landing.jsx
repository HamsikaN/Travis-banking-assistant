import { Link } from "react-router-dom";

export default function Landing() {
  return (
    <main className="container hero">
      <div className="orb" aria-hidden="true" />
      <h1>TRAVIS Banking Support</h1>
      <p>Choose how you want to sign in.</p>
      <nav aria-label="Sign in options" className="actions">
        <Link className="button" to="/login?role=customer">Customer Login</Link>
        <Link className="button secondary" to="/login?role=agent">Agent Login</Link>
      </nav>
      <p className="note">Educational prototype. Uses synthetic data only.</p>
    </main>
  );
}