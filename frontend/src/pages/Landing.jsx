import { Link } from "react-router-dom";

export default function Landing() {
  return (
    <div className="center-page">
      <main className="landing">
        <div className="orb" aria-hidden="true" />
        <h1>TRAVIS</h1>
        <p className="tagline">Voice-enabled banking support for customers and agents.</p>

        <nav aria-label="Sign in options" className="actions">
            <Link className="button" to="/login?role=customer">Customer Login</Link>
            <Link className="button" to="/login?role=agent">Agent Login</Link>
        </nav>
      </main>
    </div>
  );
}

 