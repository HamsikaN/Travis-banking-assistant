import { useAuth } from "../context/AuthContext";

export default function AgentPage() {
  const { user, logout } = useAuth();
  return (
    <main className="container">
      <h1>Agent Dashboard</h1>
      <p>Signed in as {user.email}</p>
      <button className="button" onClick={logout}>Sign out</button>
    </main>
  );
}